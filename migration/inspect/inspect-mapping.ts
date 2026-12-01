import { mappingDb } from "../src/database.js";

async function main() {
  try {
    const [summaryRows] = await mappingDb.query(`
      SELECT
        adopted_source,
        CASE
          WHEN customer_source_id = '未選択' THEN '未選択'
          ELSE '選択済み'
        END AS customer_status,
        CASE
          WHEN eigyou_source_id = '未選択' THEN '未選択'
          ELSE '選択済み'
        END AS eigyou_status,
        COUNT(*) AS total
      FROM mapping_party_merges
      GROUP BY
        adopted_source,
        customer_status,
        eigyou_status
      ORDER BY
        adopted_source,
        customer_status,
        eigyou_status
    `);

    console.log("\n===== 採用元・旧IDの選択状況 =====");
    console.table(summaryRows);

    const [detailRows] = await mappingDb.query(`
      SELECT
        id,
        customer_source_id,
        eigyou_source_id,
        adopted_source,
        merged_party_id
      FROM mapping_party_merges
      ORDER BY id
    `);

    console.log("\n===== 名寄せ結果の全47件 =====");
    console.table(detailRows);
  } finally {
    await mappingDb.end();
  }
}

main().catch((error) => {
  console.error("名寄せ結果確認エラー:", error);
  process.exitCode = 1;
});