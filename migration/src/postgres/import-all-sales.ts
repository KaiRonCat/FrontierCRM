import type { PoolClient } from "pg";
import type { RowDataPacket } from "mysql2";

import { postgres } from "../postgres.js";

import {
  customerDb,
  salesDb,
  mappingDb,
} from "../database.js";

import { convertCompanies } from "../migration/convert-companies.js";
import { convertDate } from "../migration/convert-date.js";
import { getTargetUserName } from "../migration/resolve-user.js";

import type { SourceRow } from "../migration/load-source-companies.js";
import type { SelectedCompanySource } from "../migration/select-company-source.js";

const BATCH_SIZE = 300;

const COMPANY_COLUMNS = [
  "id",
  "name",
  "kana",
  "postal_code",
  "address1",
  "address2",
  "tel",
  "fax",
  "rep_position",
  "rep_name",
  "rep_mobile",
  "shitei_koujou",
  "ninshou_koujou",
  "shinkoukai",
  "group_name",
  "denwachou",
  "url",
  "rank",
  "software_id",
  "software_start_date",
  "software_years",
  "software_end_date",
  "b_software_id",
  "sales_note",
  "customer_note",
  "dealer",
  "delivery_date",
  "calendar_quantity",
  "pref_code",
  "chiku_name",
  "city_id",
  "sales_area_name",
  "sales_area_id",
  "created_at",
  "updated_at",
  "deleted_at",
];

const VISIT_COLUMNS = [
  "id",
  "company_id",
  "history_type",
  "date",
  "title",
  "category",
  "content",
  "user_id",
  "user_name",
  "created_at",
  "updated_at",
  "updated_by",
  "deleted_at",
  "deleted_by",
];

function normalizeSoftware(value: unknown): string {
  const name = String(value ?? "").trim();

  if (name === "BL(W)") return "bl";

  return name.normalize("NFKC").toLowerCase();
}

function normalizeArea(value: unknown): string {
  return String(value ?? "")
    .trim()
    .normalize("NFKC")
    .replace(/^\d+\s*\.\s*/, "")
    .replace(/･/g, "・");
}

function normalizeUserName(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/\s+/g, "")
    .toLowerCase();
}

function toPostgresValue(value: unknown): unknown {
  if (value == null) return null;

  if (
    typeof value === "object" &&
    "toDate" in value &&
    typeof value.toDate === "function"
  ) {
    return value.toDate();
  }

  return value;
}

function addCount(
  map: Map<string, number>,
  name: string
): void {
  map.set(name, (map.get(name) ?? 0) + 1);
}

function printCounts(
  title: string,
  map: Map<string, number>
): void {
  console.log(`\n===== ${title} =====`);

  console.table(
    Array.from(
      map,
      ([name, count]) => ({ name, count })
    )
  );
}

async function insertMany(
  client: PoolClient,
  table: string,
  columns: string[],
  rows: unknown[][]
): Promise<void> {
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const values: unknown[] = [];

    const placeholders = batch.map((row) => {
      if (row.length !== columns.length) {
        throw new Error(`カラム数不一致: ${table}`);
      }

      const params = row.map((value) => {
        values.push(toPostgresValue(value));
        return `$${values.length}`;
      });

      return `(${params.join(", ")})`;
    });

    await client.query(
      `
        INSERT INTO ${table} (
          ${columns.join(", ")}
        )
        VALUES ${placeholders.join(", ")}
      `,
      values
    );

    const completed = Math.min(
      i + BATCH_SIZE,
      rows.length
    );

    if (
      completed === rows.length ||
      completed % 3000 === 0
    ) {
      console.log(
        `${table}: ${completed} / ${rows.length}`
      );
    }
  }
}

async function getMaxId(
  client: PoolClient,
  table: string
): Promise<number> {
  const result = await client.query(`
    SELECT COALESCE(MAX(id), 0) AS max_id
    FROM ${table}
  `);

  const id = Number(result.rows[0].max_id);

  if (!Number.isSafeInteger(id) || id < 0) {
    throw new Error(`不正な最大ID: ${table}`);
  }

  return id;
}

async function getCount(
  client: PoolClient,
  table: string
): Promise<number> {
  const result = await client.query(`
    SELECT COUNT(*) AS total
    FROM ${table}
  `);

  return Number(result.rows[0].total);
}

async function resetSequence(
  client: PoolClient,
  table: string
): Promise<void> {
  await client.query(
    `
      SELECT setval(
        pg_get_serial_sequence($1, 'id'),
        COALESCE(MAX(id), 1),
        MAX(id) IS NOT NULL
      )
      FROM ${table}
    `,
    [table]
  );
}

async function main(): Promise<void> {
  let client: PoolClient | undefined;
  let transactionStarted = false;

  try {
    // 旧営業DBの全会社を取得
    const [sourceCompanies] =
      await salesDb.query<SourceRow[]>(`
        SELECT *
        FROM Kokyak
        ORDER BY CD
      `);

    console.log(
      `旧営業DB会社数: ${sourceCompanies.length} 件`
    );

    if (sourceCompanies.length === 0) {
      throw new Error("移行元会社データがありません。");
    }

    // 旧営業DBの全訪問履歴を取得
    const [sourceVisits] =
      await salesDb.query<RowDataPacket[]>(`
        SELECT *
        FROM Houmon
        ORDER BY Kokyak_CD, Houmon_Date
      `);

    console.log(
      `旧営業DB訪問履歴数: ${sourceVisits.length} 件`
    );

    client = await postgres.connect();

    // トランザクション開始
    await client.query("BEGIN");
    transactionStarted = true;

    // 登録中の会社・訪問履歴の同時更新を防止
    await client.query(`
      LOCK TABLE
        customer.companies,
        customer.visit_history
      IN SHARE ROW EXCLUSIVE MODE
    `);

    const companyCountBefore = await getCount(
      client,
      "customer.companies"
    );

    const visitCountBefore = await getCount(
      client,
      "customer.visit_history"
    );

    let nextCompanyId = await getMaxId(
      client,
      "customer.companies"
    );

    let nextVisitId = await getMaxId(
      client,
      "customer.visit_history"
    );

    console.log(
      `既存会社数: ${companyCountBefore} 件`
    );

    console.log(
      `既存訪問履歴数: ${visitCountBefore} 件`
    );

    console.log(
      `追加開始会社ID: ${nextCompanyId + 1}`
    );

    // 旧会社コードと新会社IDの対応表
    const companyIdMap = new Map<string, number>();

    const selected: SelectedCompanySource[] = [];

    for (const row of sourceCompanies) {
      const oldId = String(row.CD ?? "").trim();

      if (!oldId) {
        throw new Error("旧会社コードが未設定です。");
      }

      if (companyIdMap.has(oldId)) {
        throw new Error(
          `旧会社コード重複: ${oldId}`
        );
      }

      const newId = ++nextCompanyId;

      companyIdMap.set(oldId, newId);

      selected.push({
        mergedId: newId,
        source: "EIGYOU",
        row,
        customerRow: null,
        salesRow: row,
        customerSourceId: "未選択",
        salesSourceId: oldId,
      });
    }

    // 既存の会社変換処理を使用
    const converted = await convertCompanies(selected);

    if (converted.errors.length > 0) {
      console.error(converted.errors);

      throw new Error(
        "会社データの変換に失敗しました。"
      );
    }

    if (
      converted.companies.length !==
      sourceCompanies.length
    ) {
      throw new Error("会社変換件数が一致しません。");
    }

    // ソフトマスター
    const softwareResult = await client.query(`
      SELECT id, name_short
      FROM master.software
      WHERE name_short IS NOT NULL
      ORDER BY id
    `);

    const softwareMap = new Map<string, string>();

    for (const row of softwareResult.rows) {
      const name = normalizeSoftware(row.name_short);

      // 同名の場合は小さいIDを使用
      // 「※」はID 1
      if (name && !softwareMap.has(name)) {
        softwareMap.set(name, String(row.id));
      }
    }

    // 営業エリアマスター
    const areaResult = await client.query(`
      SELECT id, prefecture_code, name
      FROM master.sales_areas
      ORDER BY id
    `);

    const areaMap = new Map<string, string>();

    for (const row of areaResult.rows) {
      const key =
        `${String(row.prefecture_code).trim()}:` +
        normalizeArea(row.name);

      if (!areaMap.has(key)) {
        areaMap.set(key, String(row.id));
      }
    }

    // 社員マスター
    const userResult = await client.query(`
      SELECT id, name_short
      FROM employee.users
      WHERE name_short IS NOT NULL
      ORDER BY id
    `);

    const userMap = new Map<string, string>();
    const duplicateUsers = new Set<string>();

    for (const row of userResult.rows) {
      const name = normalizeUserName(row.name_short);

      if (!name) continue;

      if (userMap.has(name)) {
        duplicateUsers.add(name);
      } else {
        userMap.set(name, String(row.id));
      }
    }

    for (const name of duplicateUsers) {
      userMap.delete(name);
    }

    const unmatchedSoftware = new Map<string, number>();
    const unmatchedAreas = new Map<string, number>();
    const unmatchedUsers = new Map<string, number>();

    const skippedVisits = new Map<string, number>();

    function resolveSoftwareId(
      value: unknown
    ): string | null {
      const name = normalizeSoftware(value);

      if (!name) return null;

      const id = softwareMap.get(name);

      if (!id) {
        addCount(
          unmatchedSoftware,
          String(value)
        );

        return null;
      }

      return id;
    }

    function resolveAreaId(
      prefCode: unknown,
      areaName: unknown
    ): string | null {
      const name = normalizeArea(areaName);

      if (!name) return null;

      const key =
        `${String(prefCode ?? "").trim()}:${name}`;

      const id = areaMap.get(key);

      if (!id) {
        addCount(unmatchedAreas, key);
        return null;
      }

      return id;
    }

    const now = new Date();

    // 会社登録データ作成
    const companyRows = converted.companies.map(
      (company) => {
        const data = company.data;

        const record: Record<string, unknown> = {
          ...data,

          id: company.mergedId,

          software_id: resolveSoftwareId(
            data.software_id
          ),

          b_software_id: resolveSoftwareId(
            data.b_software_id
          ),

          sales_area_id: resolveAreaId(
            data.pref_code,
            data.sales_area_name
          ),

          created_at: data.created_at ?? now,
          updated_at: now,
          deleted_at: null,
        };

        return COMPANY_COLUMNS.map(
          (column) => record[column] ?? null
        );
      }
    );

    // 訪問履歴登録データ作成
    const visitRows: unknown[][] = [];

    for (const row of sourceVisits) {
      const oldCompanyId = String(
        row.Kokyak_CD ?? ""
      ).trim();

      const newCompanyId =
        companyIdMap.get(oldCompanyId);

      if (newCompanyId === undefined) {
        addCount(
          skippedVisits,
          "対応する会社なし"
        );

        continue;
      }

      const rawDate = row.Houmon_Date;

      const date = convertDate(
        rawDate instanceof Date ||
        typeof rawDate === "string"
          ? rawDate
          : rawDate == null
            ? null
            : String(rawDate)
      );

      if (!date) {
        addCount(
          skippedVisits,
          "訪問日未設定・変換不可"
        );

        continue;
      }

      const sourceName = String(
        row.Tanto ?? ""
      ).trim();

      const userName =
        getTargetUserName(sourceName, "sales") ?? "";

      const userId = userName
        ? userMap.get(
            normalizeUserName(userName)
          ) ?? null
        : null;

      if (userName && !userId) {
        addCount(unmatchedUsers, userName);
      }

      const record: Record<string, unknown> = {
        id: ++nextVisitId,
        company_id: newCompanyId,
        history_type: "sales",
        date,
        title: "",
        category: "",
        content: String(row.Naiyou ?? "").trim(),
        user_id: userId,
        user_name: userName,
        created_at: date,
        updated_at: now,
        updated_by: null,
        deleted_at: null,
        deleted_by: null,
      };

      visitRows.push(
        VISIT_COLUMNS.map(
          (column) => record[column] ?? null
        )
      );
    }

    // 既存データは削除せず追加登録
    console.log("\n===== 会社追加登録 =====");

    await insertMany(
      client,
      "customer.companies",
      COMPANY_COLUMNS,
      companyRows
    );

    console.log("\n===== 訪問履歴追加登録 =====");

    await insertMany(
      client,
      "customer.visit_history",
      VISIT_COLUMNS,
      visitRows
    );

    // 登録件数確認
    const companyCountAfter = await getCount(
      client,
      "customer.companies"
    );

    const visitCountAfter = await getCount(
      client,
      "customer.visit_history"
    );

    if (
      companyCountAfter !==
      companyCountBefore + companyRows.length
    ) {
      throw new Error("会社登録件数が一致しません。");
    }

    if (
      visitCountAfter !==
      visitCountBefore + visitRows.length
    ) {
      throw new Error(
        "訪問履歴登録件数が一致しません。"
      );
    }

    // IDシーケンス調整
    await resetSequence(
      client,
      "customer.companies"
    );

    await resetSequence(
      client,
      "customer.visit_history"
    );

    await client.query("COMMIT");
    transactionStarted = false;

    console.log("\n===== 移行完了 =====");

    console.table([
      {
        table: "会社",
        before: companyCountBefore,
        added: companyRows.length,
        after: companyCountAfter,
      },
      {
        table: "訪問履歴",
        before: visitCountBefore,
        added: visitRows.length,
        after: visitCountAfter,
      },
    ]);

    printCounts(
      "未照合ソフト",
      unmatchedSoftware
    );

    printCounts(
      "未照合営業エリア",
      unmatchedAreas
    );

    printCounts(
      "未照合担当者",
      unmatchedUsers
    );

    printCounts(
      "登録対象外の訪問履歴",
      skippedVisits
    );
  } catch (error) {
    if (client && transactionStarted) {
      await client.query("ROLLBACK");

      console.error(
        "データ変更をロールバックしました。"
      );
    }

    throw error;
  } finally {
    client?.release();

    await Promise.all([
      postgres.end(),
      customerDb.end(),
      salesDb.end(),
      mappingDb.end(),
    ]);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
