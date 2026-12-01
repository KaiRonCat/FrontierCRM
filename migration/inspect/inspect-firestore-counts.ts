
import { db } from "../src/firebase.js";

const collections = [
  "companies",
  "company_legacy_data",
  "company_contacts",
  "visit_history",
];

async function main() {
  console.log("\n===== Firestore 移行対象コレクション =====");

  for (const name of collections) {
    const snapshot = await db.collection(name).count().get();

    console.log(`${name}: ${snapshot.data().count} 件`);
  }
}

main().catch((error) => {
  console.error("Firestore件数確認エラー:", error);
  process.exitCode = 1;
});
