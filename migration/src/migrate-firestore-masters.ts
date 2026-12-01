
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

function compareCode(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;

  const valueA = Number(a);
  const valueB = Number(b);

  if (Number.isFinite(valueA) && Number.isFinite(valueB)) {
    return valueA - valueB;
  }

  return String(a).localeCompare(String(b));
}

function compareNumber(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;

  return Number(a) - Number(b);
}

async function migrateFirestoreMasters() {
  console.log("Firestoreマスターの読み込みを開始します。");

  const [
    softwareSnapshot,
    dealerSnapshot,
    deliverySnapshot,
    salesAreaSnapshot,
    citiesSnapshot,
  ] = await Promise.all([
    db.collection("software").get(),
    db.collection("dealer_master").get(),
    db.collection("delivery_categories").get(),
    db.collection("sales_areas").get(),
    db.collection("cities").get(),
  ]);

  console.log(`software: ${softwareSnapshot.size} 件`);
  console.log(`dealer_master: ${dealerSnapshot.size} 件`);
  console.log(`delivery_categories: ${deliverySnapshot.size} 件`);
  console.log(`sales_areas: ${salesAreaSnapshot.size} 件`);
  console.log(`cities: ${citiesSnapshot.size} 件`);

  const client = await postgres.connect();

  try {
    await client.query("BEGIN");

    // 既存の販売店のID順を取得
    const dealerOrderResult = await client.query(`
      SELECT id, name
      FROM master.dealer_master
      ORDER BY id ASC
    `);

    if (dealerOrderResult.rows.length !== dealerSnapshot.size) {
      throw new Error(
        `販売店の件数が一致しません。PostgreSQL: ${dealerOrderResult.rows.length}件、Firestore: ${dealerSnapshot.size}件`
      );
    }

    // 現在のID順をFirestoreの販売店に引き継ぐ
    const dealerQueues = new Map<string, number[]>();

    for (const [index, row] of dealerOrderResult.rows.entries()) {
      const key = row.name == null ? "" : String(row.name);
      const queue = dealerQueues.get(key) ?? [];

      queue.push(index + 1);
      dealerQueues.set(key, queue);
    }

    const dealerOrder = new Map<string, number>();

    for (const doc of dealerSnapshot.docs) {
      const data = doc.data();
      const key = data.name == null ? "" : String(data.name);
      const queue = dealerQueues.get(key);

      if (!queue || queue.length === 0) {
        throw new Error(
          `販売店の既存データとFirestoreの名称が一致しません: ${key}`
        );
      }

      const sortNo = queue.shift();

      if (sortNo === undefined) {
        throw new Error(`販売店の並び順を取得できません: ${key}`);
      }

      dealerOrder.set(doc.id, sortNo);
    }

    // 1. ソフトウェア：sort_no昇順
    const softwareDocs = [...softwareSnapshot.docs].sort((a, b) => {
      const result = compareNumber(
        a.data().sort_no,
        b.data().sort_no
      );

      return result !== 0
        ? result
        : a.id.localeCompare(b.id);
    });

    // 2. 販売店：現在のPostgreSQL ID順
    const dealerDocs = [...dealerSnapshot.docs].sort((a, b) => {
      return (
        (dealerOrder.get(a.id) ?? 0) -
        (dealerOrder.get(b.id) ?? 0)
      );
    });

    // 3. 納品カテゴリー：sort_no昇順
    const deliveryDocs = [...deliverySnapshot.docs].sort((a, b) => {
      const result = compareNumber(
        a.data().sort_no,
        b.data().sort_no
      );

      return result !== 0
        ? result
        : a.id.localeCompare(b.id);
    });

    // 4. 営業エリア：都道府県コード、sort_order昇順
    const salesAreaDocs = [...salesAreaSnapshot.docs].sort((a, b) => {
      const prefectureResult = compareCode(
        a.data().prefecture_code,
        b.data().prefecture_code
      );

      if (prefectureResult !== 0) {
        return prefectureResult;
      }

      const sortResult = compareNumber(
        a.data().sort_order,
        b.data().sort_order
      );

      return sortResult !== 0
        ? sortResult
        : a.id.localeCompare(b.id);
    });

    // 5. 市区町村：市町村コード昇順
    const cityDocs = [...citiesSnapshot.docs].sort((a, b) => {
      const result = compareCode(
        a.data().base_city_code,
        b.data().base_city_code
      );

      return result !== 0
        ? result
        : a.id.localeCompare(b.id);
    });

    // 参照データが残っていないことを確認
    const deliveryReference = await client.query(`
      SELECT COUNT(*)::int AS row_count
      FROM customer.company_deliveries
      WHERE category_id IS NOT NULL
    `);

    const softwareReference = await client.query(`
      SELECT COUNT(*)::int AS row_count
      FROM customer.companies
      WHERE software_id IS NOT NULL
         OR b_software_id IS NOT NULL
    `);

    if (
      Number(deliveryReference.rows[0].row_count) > 0 ||
      Number(softwareReference.rows[0].row_count) > 0
    ) {
      throw new Error(
        "納品カテゴリーまたはソフトウェアが他テーブルから参照されています。処理を中止しました。"
      );
    }

    // 販売店にsort_noを追加
    await client.query(`
      ALTER TABLE master.dealer_master
      ADD COLUMN IF NOT EXISTS sort_no integer
    `);

    // 営業エリアのsort_orderをsort_noに変更
    const salesAreaColumns = await client.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'master'
        AND table_name = 'sales_areas'
        AND column_name IN ('sort_order', 'sort_no')
    `);

    const hasSortOrder = salesAreaColumns.rows.some(
      (row) => row.column_name === "sort_order"
    );

    const hasSortNo = salesAreaColumns.rows.some(
      (row) => row.column_name === "sort_no"
    );

    if (hasSortOrder && hasSortNo) {
      throw new Error(
        "sales_areasにsort_orderとsort_noの両方があります。処理を中止しました。"
      );
    }

    if (hasSortOrder) {
      await client.query(`
        ALTER TABLE master.sales_areas
        RENAME COLUMN sort_order TO sort_no
      `);
    } else if (!hasSortNo) {
      throw new Error(
        "sales_areasのsort_orderまたはsort_noが見つかりません。"
      );
    }

    console.log("既存のマスターデータを入れ替えています。");

    // 市区町村の自己参照を解除してから削除
    await client.query(`
      UPDATE master.cities
      SET parent_id = NULL
      WHERE parent_id IS NOT NULL
    `);

    // 参照元から先に削除
    await client.query(`DELETE FROM master.cities`);
    await client.query(`DELETE FROM master.sales_areas`);
    await client.query(`DELETE FROM master.dealer_master`);
    await client.query(`DELETE FROM master.delivery_categories`);
    await client.query(`DELETE FROM master.software`);

    // 1. ソフトウェア
    for (const [index, doc] of softwareDocs.entries()) {
      const data = doc.data();
      const id = index + 1;

      await client.query(
        `INSERT INTO master.software
          (id, maker, group_code, name, name_short, type, purpose,
           sort_no, created_at, deleted_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          id,
          data.maker ?? null,
          data.code ?? null,
          data.name ?? null,
          data.name_short ?? null,
          data.type ?? null,
          data.purpose ?? null,
          data.sort_no ?? null,
          toDate(data.created_at),
          toDate(data.deleted_at),
        ]
      );
    }

    // 2. 販売店
    for (const [index, doc] of dealerDocs.entries()) {
      const data = doc.data();
      const id = index + 1;

      await client.query(
        `INSERT INTO master.dealer_master
          (id, name, sort_no)
         VALUES ($1, $2, $3)`,
        [
          id,
          data.name ?? null,
          id,
        ]
      );
    }

    // 3. 納品カテゴリー
    const deliveryFields = [
      "show_item_name",
      "show_delivery_date",
      "show_maker",
      "show_software_id",
      "show_model_number",
      "show_serial_number",
      "show_start_date",
      "show_years",
      "show_end_date",
      "show_contract_type",
      "show_fee_type",
      "show_amount",
      "show_has_maintenance",
      "show_ownership",
      "show_memo",
    ] as const;

    for (const [index, doc] of deliveryDocs.entries()) {
      const data = doc.data();
      const id = index + 1;

      const values = [
        id,
        data.category_name ?? null,
        data.sort_no ?? null,
        ...deliveryFields.map((field) => data[field] ?? false),
        toDate(data.created_at),
        toDate(data.updated_at),
        toDate(data.deleted_at),
      ];

      await client.query(
        `INSERT INTO master.delivery_categories
          (id, category_name, sort_no,
           ${deliveryFields.join(", ")},
           created_at, updated_at, deleted_at)
         VALUES (${values.map((_, index) => `$${index + 1}`).join(", ")})`,
        values
      );
    }

    // 4. 営業エリア
    const salesAreaIds = new Map<string, number>();

    for (const [index, doc] of salesAreaDocs.entries()) {
      const data = doc.data();
      const id = index + 1;

      await client.query(
        `INSERT INTO master.sales_areas
          (id, prefecture_code, name, memo, enabled,
           created_at, updated_at, sort_no)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          id,
          data.prefecture_code ?? null,
          data.name ?? null,
          data.memo ?? null,
          data.enabled ?? false,
          toDate(data.created_at),
          toDate(data.updated_at),
          data.sort_order ?? null,
        ]
      );

      salesAreaIds.set(doc.id, id);
    }

    // 5. 市区町村
    const cityIds = new Map<string, number>();

    const cityParents: Array<{
      cityId: number;
      parentDocumentId: string;
    }> = [];

    for (const [index, doc] of cityDocs.entries()) {
      const data = doc.data();
      const id = index + 1;

      const parentDocumentId = getReferenceId(data.parent_id);
      const salesAreaDocumentId = getReferenceId(data.sales_area_id);

      let salesAreaId: number | null = null;

      if (salesAreaDocumentId !== null) {
        const mappedId = salesAreaIds.get(salesAreaDocumentId);

        if (mappedId === undefined) {
          throw new Error(
            `営業エリアの参照先が見つかりません: ${salesAreaDocumentId}`
          );
        }

        salesAreaId = mappedId;
      }

      await client.query(
        `INSERT INTO master.cities
          (id, parent_id, prefecture_code, base_city_code, name,
           user_id, enabled, created_at, updated_at, sales_area_id)
         VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          id,
          data.prefecture_code ?? null,
          data.base_city_code ?? null,
          data.name ?? null,
          data.user_id === "" || data.user_id == null
            ? null
            : data.user_id,
          data.enabled ?? false,
          toDate(data.created_at),
          toDate(data.updated_at),
          salesAreaId,
        ]
      );

      cityIds.set(doc.id, id);

      if (parentDocumentId !== null) {
        cityParents.push({
          cityId: id,
          parentDocumentId,
        });
      }
    }

    // 親市区町村を紐付け
    for (const relation of cityParents) {
      const parentId = cityIds.get(relation.parentDocumentId);

      if (parentId === undefined) {
        throw new Error(
          `親市区町村の参照先が見つかりません: ${relation.parentDocumentId}`
        );
      }

      await client.query(
        `UPDATE master.cities
         SET parent_id = $1
         WHERE id = $2`,
        [parentId, relation.cityId]
      );
    }

    // IDシーケンスを更新
    const sequenceTables = [
      "master.software",
      "master.dealer_master",
      "master.delivery_categories",
      "master.sales_areas",
      "master.cities",
    ];

    for (const table of sequenceTables) {
      await client.query(`
        SELECT setval(
          pg_get_serial_sequence('${table}', 'id'),
          COALESCE((SELECT MAX(id) FROM ${table}), 1),
          EXISTS (SELECT 1 FROM ${table})
        )
      `);
    }

    await client.query("COMMIT");

    console.log("Firestoreマスターの再移行が完了しました。");
    console.log(`software: ${softwareDocs.length} 件`);
    console.log(`dealer_master: ${dealerDocs.length} 件`);
    console.log(`delivery_categories: ${deliveryDocs.length} 件`);
    console.log(`sales_areas: ${salesAreaDocs.length} 件`);
    console.log(`cities: ${cityDocs.length} 件`);

    console.log(
      `合計: ${
        softwareDocs.length +
        dealerDocs.length +
        deliveryDocs.length +
        salesAreaDocs.length +
        cityDocs.length
      } 件`
    );
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await postgres.end();
  }
}

migrateFirestoreMasters().catch((error) => {
  console.error("Firestoreマスター再移行エラー:", error);
  process.exitCode = 1;
});
