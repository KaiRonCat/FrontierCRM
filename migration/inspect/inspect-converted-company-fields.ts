
import { prepareMigrationData } from "../src/migration/prepare-migration-data.js";
import { customerDb, salesDb, mappingDb } from "../src/database.js";

async function main() {
  try {
    const data = await prepareMigrationData();

    const rows = data.companies.map((company) => ({
      mergedId: company.mergedId,
      source: company.source,
      pref_code: company.data.pref_code ?? "",
      chiku_name: company.data.chiku_name ?? "",
      city_id: company.data.city_id ?? "",
      sales_area_name: company.data.sales_area_name ?? "",
      sales_area_id: company.data.sales_area_id ?? "",
    }));

    console.log("\n===== 変換後の会社項目 =====");
    console.table(rows);

    console.log("\n===== 確認件数 =====");
    console.log("会社件数:", rows.length);
    console.log(
      "pref_code 未設定:",
      rows.filter((row) => !row.pref_code).length
    );
    console.log(
      "chiku_name 設定済み:",
      rows.filter((row) => row.chiku_name).length
    );
    console.log(
      "sales_area_name 設定済み:",
      rows.filter((row) => row.sales_area_name).length
    );

    console.log("\n===== 4件の名寄せ情報 =====");
    console.table(
      data.mappings
        .filter((row) =>
          [26, 28, 38, 57].includes(Number(row.merged_party_id))
        )
        .map((row) => ({
          merged_party_id: row.merged_party_id,
          customer_source_id: row.customer_source_id,
          eigyou_source_id: row.eigyou_source_id,
          adopted_source: row.adopted_source,
        }))
    );
  } finally {
    await customerDb.end();
    await salesDb.end();
    await mappingDb.end();
  }
}

main().catch((error) => {
  console.error("変換後会社項目の確認エラー:", error);
  process.exitCode = 1;
});
