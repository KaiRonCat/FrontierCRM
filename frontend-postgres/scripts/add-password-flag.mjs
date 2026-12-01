
import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const serviceAccount = JSON.parse(
  readFileSync(
    "/home/owner/frontier-crm-auth-firebase-adminsdk-fbsvc-7973e342fb.json",
    "utf8"
  )
);

initializeApp({
  credential: cert(serviceAccount),
});

const db = getFirestore();

async function main() {
  const snapshot = await db.collection("users").get();

  let batch = db.batch();
  let batchCount = 0;
  let addedCount = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();

    // 既にフィールドがある社員は変更しない
    if (Object.prototype.hasOwnProperty.call(data, "must_change_pwd")) {
      continue;
    }

    batch.update(doc.ref, {
      must_change_pwd: true,
    });

    batchCount++;
    addedCount++;

    // Firestoreの一括書き込み上限に対応
    if (batchCount === 500) {
      await batch.commit();
      batch = db.batch();
      batchCount = 0;
    }
  }

  if (batchCount > 0) {
    await batch.commit();
  }

  console.log(`対象社員数：${snapshot.size}`);
  console.log(`フィールド追加数：${addedCount}`);
  console.log("処理が完了しました。");
}

main().catch((error) => {
  console.error("処理エラー:", error);
  process.exitCode = 1;
});
