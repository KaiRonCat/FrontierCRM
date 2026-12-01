import { customerDb, salesDb, mappingDb } from "../src/database.js";

async function countRows(
  label: string,
  connection: typeof customerDb,
  table: string
) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS total FROM \`${table}\``
  );

  console.log(`${label}:`, (rows as any[])[0].total);
}

async function main() {
  try {
    console.log("\n===== 旧MySQL・顧客DB =====");
    await countRows("T_Kokyaku", customerDb, "T_Kokyaku");
    await countRows("T_Houmon", customerDb, "T_Houmon");

    console.log("\n===== 旧MySQL・営業DB =====");
    await countRows("Kokyak", salesDb, "Kokyak");
    await countRows("Houmon", salesDb, "Houmon");

    console.log("\n===== 名寄せ結果DB =====");

    const [mappingRows] = await mappingDb.query(`
      SELECT
        COUNT(*) AS total,
        SUM(customer_source_id = '未選択') AS customer_unselected,
        SUM(eigyou_source_id = '未選択') AS eigyou_unselected
      FROM mapping_party_merges
    `);

    console.table(mappingRows);

    const [sourceRows] = await mappingDb.query(`
      SELECT adopted_source, COUNT(*) AS total
      FROM mapping_party_merges
      GROUP BY adopted_source
      ORDER BY adopted_source
    `);

    console.log("採用元の内訳");
    console.table(sourceRows);

  } finally {
    await customerDb.end();
    await salesDb.end();
    await mappingDb.end();
  }
}

main().catch((error) => {
  console.error("件数確認エラー:", error);
  process.exitCode = 1;
});