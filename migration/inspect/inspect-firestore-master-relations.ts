
import { db } from "../src/firebase.js";

async function main() {
  const snapshot = await db.collection("cities").get();

  let parentCount = 0;
  let salesAreaCount = 0;
  let userCount = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();

    if (data.parent_id != null && data.parent_id !== "") {
      parentCount++;
    }

    if (data.sales_area_id != null && data.sales_area_id !== "") {
      salesAreaCount++;
    }

    if (data.user_id != null && data.user_id !== "") {
      userCount++;
    }
  }

  console.log("Firestore cities 関連項目の確認");
  console.log(`総件数: ${snapshot.size}`);
  console.log(`parent_id 設定あり: ${parentCount}`);
  console.log(`sales_area_id 設定あり: ${salesAreaCount}`);
  console.log(`user_id 設定あり: ${userCount}`);
}

main().catch((error) => {
  console.error("関連項目確認エラー:", error);
  process.exitCode = 1;
});
