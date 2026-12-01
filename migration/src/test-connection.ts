import { customerDb, salesDb, mappingDb } from "./database.js";
import { db } from "./firebase.js";

async function main() {
  try {
    await customerDb.query("SELECT 1");
    console.log("旧MySQL（顧客DB）：接続成功");

    await salesDb.query("SELECT 1");
    console.log("旧MySQL（営業DB）：接続成功");

    await mappingDb.query("SELECT 1");
    console.log("名寄せ結果DB：接続成功");

    await db.collection("_connection_test").limit(1).get();
    console.log("Firestore：接続成功");
  } finally {
    await customerDb.end();
    await salesDb.end();
    await mappingDb.end();
  }
}

main().catch((error) => {
  console.error("接続確認エラー:", error);
  process.exitCode = 1;
});