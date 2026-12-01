import { prepareMigrationData } from "./migration/prepare-migration-data.js";
import { validateMigrationData } from "./migration/validate-migration-data.js";
import { writeMigrationData } from "./migration/write-migration.js";
import { customerDb, salesDb, mappingDb } from "./database.js";

async function main(): Promise<void> {
  try {
    console.log("===== Frontier CRM データ移行 =====");

    const data = await prepareMigrationData();
    const result = validateMigrationData(data);

    console.log("\n===== 読み込み・変換件数 =====");
    console.table(result.counts);

    if (!result.valid) {
      console.error("\n===== 検証エラー =====");
      result.errors.forEach((error, index) => {
        console.error(`${index + 1}. ${error}`);
      });

      throw new Error(
        "検証エラーがあるため、Firestoreへの登録を中止しました。"
      );
    }

    console.log("\n検証成功。");

    if (process.argv.includes("--dry-run")) {
      console.log(
        "\nドライラン完了。Firestoreへの書き込みは行っていません。"
      );
      return;
    }

    console.log("\nFirestoreへの登録を開始します。");

    await writeMigrationData({
      companies: data.companies,
      legacyData: data.legacyData,
      contacts: data.contacts,
      deliveries: data.deliveries,
      visits: data.visits,
    });

    console.log("\n===== 5コレクションの移行処理が完了しました =====");
  } finally {
    await Promise.all([
      customerDb.end(),
      salesDb.end(),
      mappingDb.end(),
    ]);
  }
}

main().catch((error: unknown) => {
  console.error("\nデータ移行に失敗しました。");
  console.error(error);
  process.exitCode = 1;
});