import { db } from "../src/firebase.js";

async function main() {
  const snapshot = await db.collection("delivery_categories").get();

  console.log("\n===== Firestore 納品カテゴリ =====");

  for (const doc of snapshot.docs) {
    console.log(`\nドキュメントID: ${doc.id}`);
    console.log(JSON.stringify(doc.data(), null, 2));
  }

  console.log("\n===== 取得件数 =====");
  console.log(`納品カテゴリ: ${snapshot.size} 件`);
}

main().catch((error) => {
  console.error("納品カテゴリ確認エラー:", error);
  process.exitCode = 1;
});