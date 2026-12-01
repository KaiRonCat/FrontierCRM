
import { db } from "../src/firebase.js";

const collections = [
  "software",
  "dealer_master",
  "delivery_categories",
  "cities",
  "sales_areas",
];

async function main() {
  console.log("Firestore マスターデータ件数");

  for (const collectionName of collections) {
    const snapshot = await db.collection(collectionName).count().get();

    console.log(`${collectionName}: ${snapshot.data().count} 件`);
  }
}

main().catch((error) => {
  console.error("Firestore件数確認エラー:", error);
  process.exitCode = 1;
});
