import type { PoolClient } from "pg";
import { postgres } from "../postgres.js";
import { prepareMigrationData } from "../migration/prepare-migration-data.js";
import { convertOfficeNotices } from "../migration/convert-office-notices.js";
import { customerDb, salesDb, mappingDb } from "../database.js";

type MigrationData = Awaited<ReturnType<typeof prepareMigrationData>>;
type Row = Record<string, unknown>;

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
] as const;

function toPostgresValue(value: unknown): unknown {
  if (value == null) {
    return null;
  }

  if (
    typeof value === "object" &&
    "toDate" in value &&
    typeof value.toDate === "function"
  ) {
    return value.toDate();
  }

  return value;
}

async function insertMany(
  client: PoolClient,
  table: string,
  columns: readonly string[],
  rows: unknown[][]
): Promise<void> {
  let inserted = 0;

  for (let start = 0; start < rows.length; start += BATCH_SIZE) {
    const batch = rows.slice(start, start + BATCH_SIZE);

    if (batch.length === 0) {
      continue;
    }

    const values: unknown[] = [];
    const placeholders: string[] = [];

    for (const row of batch) {
      if (row.length !== columns.length) {
        throw new Error(`${table}: カラム数とデータ数が一致しません。`);
      }

      const rowPlaceholders: string[] = [];

      for (const value of row) {
        values.push(toPostgresValue(value));
        rowPlaceholders.push(`$${values.length}`);
      }

      placeholders.push(`(${rowPlaceholders.join(", ")})`);
    }

    await client.query(
      `INSERT INTO ${table} (${columns.join(", ")})
       VALUES ${placeholders.join(", ")}`,
      values
    );

    inserted += batch.length;

    console.log(
      `${table}: ${inserted.toLocaleString()} / ${rows.length.toLocaleString()} 件`
    );
  }
}

// customer.companies に不足しているカラムを追加する
async function ensureCompanyColumns(
  client: PoolClient
): Promise<void> {
  await client.query(`
    ALTER TABLE customer.companies
      ADD COLUMN IF NOT EXISTS pref_code char(2),
      ADD COLUMN IF NOT EXISTS chiku_name text,
      ADD COLUMN IF NOT EXISTS city_id bigint,
      ADD COLUMN IF NOT EXISTS sales_area_name text,
      ADD COLUMN IF NOT EXISTS sales_area_id bigint,
      ADD COLUMN IF NOT EXISTS rep_position varchar(255),
      ADD COLUMN IF NOT EXISTS rep_mobile varchar(50)
  `);
}

// PostgreSQLのソフトウェアマスターから直接IDを取得する
async function loadSoftwareIdMap(
  client: PoolClient
): Promise<Map<string, number>> {
  const result = await client.query<{
    id: string;
    name_short: string;
  }>(`
    SELECT id, name_short
    FROM master.software
    WHERE name_short IS NOT NULL
      AND BTRIM(name_short) <> ''
    ORDER BY id
  `);

  const mapping = new Map<string, number>();

  for (const row of result.rows) {
    const name = row.name_short.trim().toLowerCase();

    // 同じ名称が複数ある場合は、IDが最小のものを採用する
    if (!mapping.has(name)) {
      mapping.set(name, Number(row.id));
    }
  }

  return mapping;
}

async function loadDeliveryCategoryIds(
  client: PoolClient
): Promise<Map<string, number>> {
  const result = await client.query<{
    id: string;
    category_name: string;
  }>(`
    SELECT id, category_name
    FROM master.delivery_categories
  `);

  return new Map(
    result.rows.map((row) => [
      row.category_name,
      Number(row.id),
    ])
  );
}

async function loadEmployeeIdMap(
  client: PoolClient
): Promise<Map<string, number>> {
  const result = await client.query<{
    id: string;
    name_short: string;
  }>(`
    SELECT id, name_short
    FROM employee.users
    WHERE name_short IS NOT NULL
      AND BTRIM(name_short) <> ''
  `);

  const grouped = new Map<string, number[]>();

  for (const row of result.rows) {
    const name = row.name_short.trim();
    const ids = grouped.get(name) ?? [];

    ids.push(Number(row.id));
    grouped.set(name, ids);
  }

  const mapping = new Map<string, number>();

  for (const [name, ids] of grouped) {
    if (ids.length === 1) {
      const employeeId = ids[0];

      if (employeeId !== undefined) {
        mapping.set(name, employeeId);
      }
    }
  }

  return mapping;
}

function resolveSoftwareId(
  sourceName: unknown,
  mapping: Map<string, number>,
  companyId: number,
  fieldName: string
): number | null {
  if (sourceName == null || sourceName === "") {
    return null;
  }

  const name = String(sourceName).trim();

  if (!name) {
    return null;
  }

  const id = mapping.get(name.toLowerCase());

  if (id === undefined) {
    throw new Error(
      `会社ID ${companyId}: ${fieldName}「${name}」に対応するソフトウェアマスターが見つかりません。`
    );
  }

  return id;
}

async function createLegacyDataTable(
  client: PoolClient
): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS customer.company_legacy_data (
      id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      company_id bigint REFERENCES customer.companies(id),
      soft_text text,
      pc_text text,
      printer_text text,
      hardware_text text,
      virus_soft text,
      hoshou text,
      webupdate text,
      internet text,
      remote text,
      calendar_area text
    )
  `);
}

async function deleteMigrationData(
  client: PoolClient
): Promise<void> {
  await client.query("DELETE FROM customer.company_legacy_data");
  await client.query("DELETE FROM customer.company_contacts");
  await client.query("DELETE FROM customer.company_deliveries");
  await client.query("DELETE FROM customer.visit_history");
  await client.query("DELETE FROM customer.companies");
}

async function writeCompanies(
  client: PoolClient,
  data: MigrationData,
  softwareIds: Map<string, number>
): Promise<void> {
  const rows: unknown[][] = [];

  for (const company of data.companies) {
    const source = company.data as Row;

    rows.push([
      company.mergedId,
      source.name ?? null,
      source.kana ?? null,
      source.postal_code ?? null,
      source.address1 ?? null,
      source.address2 ?? null,
      source.tel ?? null,
      source.fax ?? null,
      source.rep_position ?? null,
      source.rep_name ?? null,
      source.rep_mobile ?? null,
      source.shitei_koujou ?? null,
      source.ninshou_koujou ?? null,
      source.shinkoukai ?? null,
      source.group_name ?? null,
      source.denwachou ?? null,
      source.url ?? null,
      source.rank ?? null,
      resolveSoftwareId(
        source.software_id,
        softwareIds,
        company.mergedId,
        "software_id"
      ),
      source.software_start_date ?? null,
      source.software_years ?? null,
      source.software_end_date ?? null,
      resolveSoftwareId(
        source.b_software_id,
        softwareIds,
        company.mergedId,
        "b_software_id"
      ),
      source.sales_note ?? null,
      source.customer_note ?? null,
      source.dealer ?? null,
      source.delivery_date ?? null,
      source.calendar_quantity ?? null,
      source.pref_code ?? null,
      source.chiku_name ?? null,
      source.city_id ?? null,
      source.sales_area_name ?? null,
      source.sales_area_id ?? null,
      source.created_at ?? new Date(),
      new Date(),
      source.deleted_at ?? null,
    ]);
  }

  await insertMany(
    client,
    "customer.companies",
    COMPANY_COLUMNS,
    rows
  );
}

async function writeLegacyData(
  client: PoolClient,
  data: MigrationData
): Promise<void> {
  const rows = data.legacyData.map((item) => [
    item.mergedCompanyId,
    item.data.soft_text,
    item.data.pc_text,
    item.data.printer_text,
    item.data.hardware_text,
    item.data.virus_soft,
    item.data.hoshou,
    item.data.webupdate,
    item.data.internet,
    item.pendingSourceData.remote,
    item.pendingSourceData.calendar_area,
  ]);

  await insertMany(
    client,
    "customer.company_legacy_data",
    [
      "company_id",
      "soft_text",
      "pc_text",
      "printer_text",
      "hardware_text",
      "virus_soft",
      "hoshou",
      "webupdate",
      "internet",
      "remote",
      "calendar_area",
    ],
    rows
  );
}

async function writeContacts(
  client: PoolClient,
  data: MigrationData
): Promise<void> {
  const rows = data.contacts.map((item) => [
    item.mergedCompanyId,
    item.name,
    item.role,
    item.mobile,
  ]);

  await insertMany(
    client,
    "customer.company_contacts",
    ["company_id", "name", "role", "mobile"],
    rows
  );
}

async function writeDeliveries(
  client: PoolClient,
  data: MigrationData,
  categoryIds: Map<string, number>
): Promise<void> {
  const rows = data.deliveries.map((item) => {
    const categoryName =
      item.category === "repair"
        ? "整備ソフト"
        : item.category === "bodywork"
          ? "鈑金ソフト"
          : null;

    if (!categoryName) {
      throw new Error(`未対応の納品カテゴリです: ${item.category}`);
    }

    const categoryId = categoryIds.get(categoryName);

    if (categoryId === undefined) {
      throw new Error(`納品カテゴリが見つかりません: ${categoryName}`);
    }

    return [
      item.mergedCompanyId,
      categoryId,
      item.deliveryDate,
      item.startDate,
      item.endDate,
      item.years,
      item.amount,
      item.hasMaintenance,
      new Date(),
      new Date(),
      null,
    ];
  });

  await insertMany(
    client,
    "customer.company_deliveries",
    [
      "company_id",
      "category_id",
      "delivery_date",
      "start_date",
      "end_date",
      "years",
      "amount",
      "has_maintenance",
      "created_at",
      "updated_at",
      "deleted_at",
    ],
    rows
  );
}

async function writeVisits(
  client: PoolClient,
  data: MigrationData,
  employeeIds: Map<string, number>
): Promise<void> {
  const rows = data.visits.map((item) => [
    item.mergedCompanyId,
    item.historyType,
    item.date,
    item.title,
    item.category,
    item.content,
    employeeIds.get(item.userName.trim()) ?? null,
    item.userName,
    item.createdAt,
    null,
    null,
    null,
    null,
  ]);

  await insertMany(
    client,
    "customer.visit_history",
    [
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
    ],
    rows
  );
}

// 営業所別・営業全体の連絡事項を登録する
async function writeOfficeNotices(
  client: PoolClient,
  notices: Awaited<ReturnType<typeof convertOfficeNotices>>
): Promise<void> {
  if (notices.length === 0) {
    throw new Error("移行元の連絡事項が0件です。");
  }

  await client.query("DELETE FROM system.office_notices");

  const rows = notices.map((item) => [
    item.office,
    item.text,
    new Date(),
  ]);

  await insertMany(
    client,
    "system.office_notices",
    [
      "office",
      "text",
      "created_at",
    ],
    rows
  );
}

async function resetIdentitySequences(
  client: PoolClient
): Promise<void> {
  const tables = [
    "customer.companies",
    "customer.company_contacts",
    "customer.company_deliveries",
    "customer.visit_history",
    "customer.company_legacy_data",
  ];

  for (const table of tables) {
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
}

export async function writePostgresMigration(): Promise<void> {
  const client = await postgres.connect();
  let transactionStarted = false;

  try {
    // 旧MySQLから最新の連絡事項を取得
    const notices = await convertOfficeNotices();

    // 連絡事項だけを移行する場合
    if (process.argv.includes("--notices-only")) {
      await client.query("BEGIN");
      transactionStarted = true;

      console.log("\n===== office_notices 登録 =====");

      await writeOfficeNotices(client, notices);

      await client.query("COMMIT");
      transactionStarted = false;

      console.log(`連絡事項: ${notices.length} 件`);
      console.log("連絡事項の移行が完了しました。");

      return;
    }

    // 通常の一括移行
    console.log("移行データの準備を開始します。");

    const data = await prepareMigrationData();

    if (data.errors.length > 0) {
      throw new Error(
        `移行データにエラーがあります。\n${data.errors.join("\n")}`
      );
    }

    const companyIds = new Set<number>();

    for (const company of data.companies) {
      if (companyIds.has(company.mergedId)) {
        throw new Error(`会社IDが重複しています: ${company.mergedId}`);
      }

      companyIds.add(company.mergedId);

      if (
        typeof company.data.name !== "string" ||
        !company.data.name.trim()
      ) {
        throw new Error(`会社ID ${company.mergedId} の会社名が空です。`);
      }
    }

    const relatedCompanyIds = [
      ...data.contacts.map((item) => item.mergedCompanyId),
      ...data.legacyData.map((item) => item.mergedCompanyId),
      ...data.deliveries.map((item) => item.mergedCompanyId),
      ...data.visits.map((item) => item.mergedCompanyId),
    ];

    for (const id of relatedCompanyIds) {
      if (!companyIds.has(id)) {
        throw new Error(`関連データの会社IDが存在しません: ${id}`);
      }
    }

    const softwareIds = await loadSoftwareIdMap(client);
    const categoryIds = await loadDeliveryCategoryIds(client);
    const employeeIds = await loadEmployeeIdMap(client);

    console.log("移行データの確認が完了しました。");
    console.log("PostgreSQLへの登録を開始します。");

    await client.query("BEGIN");
    transactionStarted = true;

    await ensureCompanyColumns(client);
    await createLegacyDataTable(client);
    await deleteMigrationData(client);

    console.log("\n===== companies 登録 =====");
    await writeCompanies(client, data, softwareIds);

    console.log("\n===== company_legacy_data 登録 =====");
    await writeLegacyData(client, data);

    console.log("\n===== company_contacts 登録 =====");
    await writeContacts(client, data);

    console.log("\n===== company_deliveries 登録 =====");
    await writeDeliveries(client, data, categoryIds);

    console.log("\n===== visit_history 登録 =====");
    await writeVisits(client, data, employeeIds);

    console.log("\n===== office_notices 登録 =====");
    await writeOfficeNotices(client, notices);

    await resetIdentitySequences(client);

    await client.query(`
      ALTER TABLE customer.companies
      DROP COLUMN IF EXISTS party_id
    `);

    await client.query("COMMIT");
    transactionStarted = false;

    console.log("\nPostgreSQLへの移行が完了しました。");
    console.log(`会社: ${data.companies.length} 件`);
    console.log(`旧データ: ${data.legacyData.length} 件`);
    console.log(`担当者: ${data.contacts.length} 件`);
    console.log(`納品情報: ${data.deliveries.length} 件`);
    console.log(`訪問履歴: ${data.visits.length} 件`);
    console.log(`連絡事項: ${notices.length} 件`);
    console.log(`未照合社員: ${data.unresolvedUsers.length} 件`);
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }

    console.error("PostgreSQLへの移行に失敗しました。");
    throw error;
  } finally {
    client.release();

    await Promise.all([
      postgres.end(),
      customerDb.end(),
      salesDb.end(),
      mappingDb.end(),
    ]);
  }
}

writePostgresMigration().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
