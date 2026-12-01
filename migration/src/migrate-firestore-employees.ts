
import { db } from "./firebase.js";
import { postgres } from "./postgres.js";

function toDate(value: unknown): Date | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) return value;

  const timestamp = value as { toDate?: () => Date };

  if (typeof timestamp.toDate === "function") {
    return timestamp.toDate();
  }

  return new Date(value as string | number);
}

function getReferenceId(value: unknown): string | null {
  if (value == null || value === "") return null;
  return String(value);
}

function getNonEmptyValue(
  primary: unknown,
  fallback: unknown
): unknown {
  if (primary != null && String(primary).trim() !== "") {
    return primary;
  }

  if (fallback != null && String(fallback).trim() !== "") {
    return fallback;
  }

  return null;
}

async function migrateFirestoreEmployees() {
  console.log("Firestore社員データの読み込みを開始します。");

  const [usersSnapshot, accountsSnapshot] = await Promise.all([
    db.collection("users").get(),
    db.collection("user_accounts").get(),
  ]);

  console.log(`users: ${usersSnapshot.size} 件`);
  console.log(`user_accounts: ${accountsSnapshot.size} 件`);

  // code が空でない社員を抽出し、数値昇順に並べる
  const migrationUsers = usersSnapshot.docs
    .filter((doc) => {
      const user = doc.data();
      return getNonEmptyValue(user.code, null) !== null;
    })
    .sort((a, b) => {
      const codeA = Number(a.data().code);
      const codeB = Number(b.data().code);

      return codeA - codeB;
    });

  const migrationUserIds = new Set(
    migrationUsers.map((doc) => doc.id)
  );

  const excludedUserIds = new Set(
    usersSnapshot.docs
      .filter((doc) => !migrationUserIds.has(doc.id))
      .map((doc) => doc.id)
  );

  console.log(`移行対象社員: ${migrationUsers.length} 件`);
  console.log(`codeなしのため除外: ${excludedUserIds.size} 件`);

  const client = await postgres.connect();

  try {
    await client.query("BEGIN");

    // 既存データを削除
    console.log("既存の社員データを削除しています。");

    await client.query(`
      DELETE FROM employee.user_accounts;
      DELETE FROM employee.users;
    `);

    // employee.users の採番を1から再スタート
    const sequenceResult = await client.query(`
      SELECT pg_get_serial_sequence(
        'employee.users',
        'id'
      ) AS sequence_name
    `);

    const sequenceName = sequenceResult.rows[0]?.sequence_name;

    if (!sequenceName) {
      throw new Error(
        "employee.users.id の自動採番シーケンスを取得できません。"
      );
    }

    await client.query(
      "SELECT setval($1::regclass, 1, false)",
      [sequenceName]
    );

    // employee.users のカラムを取得
    const usersColumnResult = await client.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'employee'
        AND table_name = 'users'
    `);

    const usersColumns = new Set(
      usersColumnResult.rows.map((row) => row.column_name)
    );

    // employee.user_accounts のカラムを取得
    const accountsColumnResult = await client.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'employee'
        AND table_name = 'user_accounts'
    `);

    const accountsColumns = new Set(
      accountsColumnResult.rows.map((row) => row.column_name)
    );

    if (usersColumns.size === 0 || accountsColumns.size === 0) {
      throw new Error("移行先テーブルのカラムを取得できません。");
    }

    // Firestore users ID -> PostgreSQL users ID
    const userIdMap = new Map<string, number>();

    console.log("employee.users を登録しています。");

    for (const doc of migrationUsers) {
      const user = doc.data();

      const data: Record<string, unknown> = {
        code: getNonEmptyValue(user.code, null),
        name: getNonEmptyValue(user.name, null),
        name_short: getNonEmptyValue(user.name_short, null),
        enabled: user.enabled ?? true,
        is_employee: user.is_employee ?? true,
        branch: user.branch ?? null,
        must_change_pwd: user.must_change_pwd ?? false,
        created_at: toDate(user.created_at),
        updated_at: toDate(user.updated_at),
      };

      if (usersColumns.has("deleted_at")) {
        data.deleted_at = user.deleted
          ? toDate(user.updated_at) ?? new Date()
          : null;
      }

      delete data.branch_id;
      delete data.created_by;
      delete data.updated_by;
      delete data.id;

      const insertData = Object.entries(data).filter(
        ([key]) => usersColumns.has(key)
      );

      if (insertData.length === 0) {
        throw new Error(
          "employee.users に登録できるカラムがありません。"
        );
      }

      const columns = insertData.map(([key]) => `"${key}"`);
      const placeholders = insertData.map(
        (_, index) => `$${index + 1}`
      );
      const values = insertData.map(([, value]) => value);

      const result = await client.query(
        `INSERT INTO employee.users
          (${columns.join(", ")})
         VALUES (${placeholders.join(", ")})
         RETURNING id`,
        values
      );

      const inserted = result.rows[0];

      if (!inserted) {
        throw new Error(
          `employee.users の登録IDを取得できません: ${doc.id}`
        );
      }

      userIdMap.set(doc.id, Number(inserted.id));
    }

    // Firebase UID -> PostgreSQL users ID
    const firebaseUidMap = new Map<string, number>();

    for (const doc of accountsSnapshot.docs) {
      const account = doc.data();
      const firestoreUserId = getReferenceId(account.user_id);

      if (!firestoreUserId) continue;

      if (excludedUserIds.has(firestoreUserId)) {
        continue;
      }

      const postgresUserId = userIdMap.get(firestoreUserId);

      if (postgresUserId !== undefined) {
        firebaseUidMap.set(doc.id, postgresUserId);
      }
    }

    function resolveUserId(value: unknown): number | null {
      const sourceId = getReferenceId(value);

      if (!sourceId) return null;

      return (
        userIdMap.get(sourceId) ??
        firebaseUidMap.get(sourceId) ??
        null
      );
    }

    console.log("登録者・更新者のIDを変換しています。");

    for (const doc of migrationUsers) {
      const user = doc.data();
      const postgresUserId = userIdMap.get(doc.id);

      if (postgresUserId === undefined) {
        throw new Error(`社員IDが見つかりません: ${doc.id}`);
      }

      const updates: string[] = [];
      const values: unknown[] = [];

      if (usersColumns.has("created_by")) {
        const createdBy = resolveUserId(user.created_by);

        values.push(createdBy);
        updates.push(`created_by = $${values.length}`);
      }

      if (usersColumns.has("updated_by")) {
        const updatedBy = resolveUserId(user.updated_by);

        values.push(updatedBy);
        updates.push(`updated_by = $${values.length}`);
      }

      if (usersColumns.has("deleted_by")) {
        const deletedBy = resolveUserId(user.deleted_by);

        values.push(deletedBy);
        updates.push(`deleted_by = $${values.length}`);
      }

      if (updates.length > 0) {
        values.push(postgresUserId);

        await client.query(
          `UPDATE employee.users
           SET ${updates.join(", ")}
           WHERE id = $${values.length}`,
          values
        );
      }
    }

    console.log("employee.user_accounts を登録しています。");

    let migratedAccounts = 0;
    let excludedAccounts = 0;

    for (const doc of accountsSnapshot.docs) {
      const account = doc.data();
      const firestoreUserId = getReferenceId(account.user_id);

      if (!firestoreUserId) {
        throw new Error(
          `user_accounts.user_id がありません: ${doc.id}`
        );
      }

      if (excludedUserIds.has(firestoreUserId)) {
        excludedAccounts++;
        continue;
      }

      const postgresUserId = userIdMap.get(firestoreUserId);

      if (postgresUserId === undefined) {
        throw new Error(
          `user_accounts の社員参照先がありません: ${doc.id} / ${firestoreUserId}`
        );
      }

      const initialEmailSentBy = resolveUserId(
        account.initial_email_sent_by
      );

      const data: Record<string, unknown> = {
        firebase_uid: doc.id,
        user_id: postgresUserId,
        email: account.email ?? null,
        role: account.role ?? null,
        mobile: account.mobile ?? null,
        initial_email_sent_at: toDate(account.initial_email_sent_at),
        initial_email_sent_by: initialEmailSentBy,
        initial_email_send_count:
          account.initial_email_send_count ?? 0,
        password_set_at: toDate(account.password_set_at),
        first_login_at: toDate(account.first_login_at),
        created_at: toDate(account.created_at),
      };

      const insertData = Object.entries(data).filter(
        ([key]) => accountsColumns.has(key)
      );

      if (insertData.length === 0) {
        throw new Error(
          "employee.user_accounts に登録できるカラムがありません。"
        );
      }

      const columns = insertData.map(([key]) => `"${key}"`);
      const placeholders = insertData.map(
        (_, index) => `$${index + 1}`
      );
      const values = insertData.map(([, value]) => value);

      await client.query(
        `INSERT INTO employee.user_accounts
          (${columns.join(", ")})
         VALUES (${placeholders.join(", ")})`,
        values
      );

      migratedAccounts++;
    }

    await client.query("COMMIT");

    console.log("Firestore社員データの移行が完了しました。");
    console.log(`employee.users: ${migrationUsers.length} 件`);
    console.log(`employee.user_accounts: ${migratedAccounts} 件`);
    console.log(`除外したアカウント: ${excludedAccounts} 件`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await postgres.end();
  }
}

migrateFirestoreEmployees().catch((error) => {
  console.error("Firestore社員データ移行エラー:", error);
  process.exitCode = 1;
});
