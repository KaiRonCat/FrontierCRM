import { customerDb, salesDb, mappingDb } from "../src/database.js";

async function inspect(
  label: string,
  connection: typeof customerDb,
  tables: string[]
) {
  console.log(`\n===== ${label} =====`);

  const [rows] = await connection.query(
    `SELECT
       TABLE_NAME,
       COLUMN_NAME,
       COLUMN_TYPE,
       IS_NULLABLE,
       COLUMN_KEY
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME IN (?)
     ORDER BY TABLE_NAME, ORDINAL_POSITION`,
    [tables]
  );

  console.table(rows);
}

async function main() {
  try {
    await inspect(
      "旧MySQL・顧客DB",
      customerDb,
      ["T_Kokyaku", "T_Houmon"]
    );

    await inspect(
      "旧MySQL・営業DB",
      salesDb,
      ["Kokyak", "Houmon"]
    );

    await inspect(
      "ローカルMySQL・名寄せ結果DB",
      mappingDb,
      ["mapping_party_merges"]
    );
  } finally {
    await customerDb.end();
    await salesDb.end();
    await mappingDb.end();
  }
}

main().catch((error) => {
  console.error("スキーマ確認エラー:", error);
  process.exitCode = 1;
});