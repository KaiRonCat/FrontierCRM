import { customerDb, salesDb, mappingDb } from "../src/database.js";

async function main() {
  try {
    const [mappingRows] = await mappingDb.query(`
      SELECT
        id,
        customer_source_id,
        eigyou_source_id,
        adopted_source,
        merged_party_id
      FROM mapping_party_merges
      ORDER BY id
    `);

    const mappings = mappingRows as any[];

    const customerIds = mappings
      .filter((row) => row.customer_source_id !== "未選択")
      .map((row) => Number(row.customer_source_id));

    const salesIds = mappings
      .filter((row) => row.eigyou_source_id !== "未選択")
      .map((row) => Number(row.eigyou_source_id));

    const [customerRows] = await customerDb.query(
      `SELECT Kokyaku_ID, Name, Name2, Hanbaiten
       FROM T_Kokyaku
       WHERE Kokyaku_ID IN (?)`,
      [customerIds]
    );

    const [salesRows] = await salesDb.query(
      `SELECT CD, Kokyaku_Name, Denwachou, Ken, Daihyou, Soft, B_Soft
       FROM Kokyak
       WHERE CD IN (?)`,
      [salesIds]
    );

    const customers = new Map(
      (customerRows as any[]).map((row) => [String(row.Kokyaku_ID), row])
    );

    const sales = new Map(
      (salesRows as any[]).map((row) => [String(row.CD), row])
    );

    const result = mappings.map((mapping) => {
      const customer =
        mapping.customer_source_id === "未選択"
          ? null
          : customers.get(String(mapping.customer_source_id));

      const salesCompany =
        mapping.eigyou_source_id === "未選択"
          ? null
          : sales.get(String(mapping.eigyou_source_id));

      const adopted =
        mapping.adopted_source === "KOKYAKU" ? customer : salesCompany;

      return {
        mapping_id: mapping.id,
        merged_party_id: mapping.merged_party_id,
        adopted_source: mapping.adopted_source,
        customer_id: mapping.customer_source_id,
        eigyou_id: mapping.eigyou_source_id,
        adopted_name:
          mapping.adopted_source === "KOKYAKU"
            ? adopted?.Name || adopted?.Name2 || "(会社名なし)"
            : adopted?.Kokyaku_Name || "(会社名なし)",
        customer_name: customer?.Name || "",
        customer_name2: customer?.Name2 || "",
        Hanbaiten: customer?.Hanbaiten || "",
        sales_name: salesCompany?.Kokyaku_Name || "",
        source_found: adopted ? "あり" : "なし",
      };
    });

    console.log("\n===== 採用元会社データ =====");
    console.table(result);

    console.log("\n===== 確認件数 =====");
    console.log("名寄せ結果:", mappings.length);
    console.log("採用元データ取得済み:", result.filter((r) => r.source_found === "あり").length);
    console.log("採用元データ未取得:", result.filter((r) => r.source_found === "なし").length);
  } finally {
    await customerDb.end();
    await salesDb.end();
    await mappingDb.end();
  }
}

main().catch((error) => {
  console.error("会社データ確認エラー:", error);
  process.exitCode = 1;
});