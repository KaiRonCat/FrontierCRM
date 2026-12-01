
import { db } from "../src/firebase.js";

async function main() {
  const citiesSnapshot = await db.collection("cities").get();

  console.log("=== cities の関連データ ===");

  for (const doc of citiesSnapshot.docs) {
    const data = doc.data();

    for (const field of ["parent_id", "sales_area_id"] as const) {
      const value = data[field];

      if (value == null || value === "") continue;

      console.log({
        field,
        cityDocumentId: doc.id,
        cityName: data.name,
        referenceValue: value,
        valueType: typeof value,
      });
    }
  }

  console.log("\n=== sales_areas のドキュメント一覧 ===");

  const salesAreasSnapshot = await db.collection("sales_areas").get();

  for (const doc of salesAreasSnapshot.docs) {
    const data = doc.data();

    console.log({
      documentId: doc.id,
      name: data.name,
      prefecture_code: data.prefecture_code,
    });
  }
}

main().catch((error) => {
  console.error("関連データ確認エラー:", error);
  process.exitCode = 1;
});
