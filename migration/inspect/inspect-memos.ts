
import { customerDb, salesDb } from "../src/database.js";

async function main(): Promise<void> {
  try {
    console.log("===== Kokyaku_Kanri.T_Memo =====");

    const [customerRows] = await customerDb.query(
      "SELECT memoID, Memo FROM T_Memo ORDER BY memoID"
    );

    console.table(customerRows);

    console.log("\n===== Eigyou_Kanri.Memo =====");

    const [salesRows] = await salesDb.query(
      "SELECT CD, Text FROM Memo ORDER BY CD"
    );

    console.table(salesRows);

    console.log("\n===== 読み込み件数 =====");
    console.log("T_Memo:", (customerRows as unknown[]).length);
    console.log("Memo:", (salesRows as unknown[]).length);

  } finally {
    await Promise.all([
      customerDb.end(),
      salesDb.end(),
    ]);
  }
}

main().catch((error: unknown) => {
  console.error("連絡事項の確認に失敗しました。");
  console.error(error);
  process.exitCode = 1;
});
