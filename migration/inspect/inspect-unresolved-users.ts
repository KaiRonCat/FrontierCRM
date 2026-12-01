
import { prepareMigrationData } from "../src/migration/prepare-migration-data.js";
import { customerDb, salesDb, mappingDb } from "../src/database.js";

async function main(): Promise<void> {
  try {
    const data = await prepareMigrationData();

    console.log("\n===== 未解決ユーザー一覧 =====");
    console.table(data.unresolvedUsers);

    console.log(`未解決件数: ${data.unresolvedUsers.length} 件`);
  } finally {
    await Promise.all([
      customerDb.end(),
      salesDb.end(),
      mappingDb.end(),
    ]);
  }
}

main().catch((error: unknown) => {
  console.error("確認エラー:", error);
  process.exitCode = 1;
});
