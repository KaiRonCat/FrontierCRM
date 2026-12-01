
import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

// Firebase Admin SDK 初期化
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
  // dealer_masterから営業所IDと営業所名の対応表を作成
  const dealerSnapshot = await db.collection("dealer_master").get();
  const branchMap = new Map();

  for (const doc of dealerSnapshot.docs) {
    const name = doc.data().name;

    if (typeof name === "string" && name.trim() !== "") {
      branchMap.set(doc.id, name.trim());
    }
  }

  // usersを取得
  const usersSnapshot = await db.collection("users").get();

  let updatedCount = 0;
  let skippedCount = 0;
  let errorCount = 0;

  let batch = db.batch();
  let batchCount = 0;

  for (const doc of usersSnapshot.docs) {
    const user = doc.data();

    // 既にbranchが登録されている場合は変更しない
    if (typeof user.branch === "string" && user.branch.trim() !== "") {
      skippedCount++;
      continue;
    }

    // branch_idがない場合
    if (typeof user.branch_id !== "string") {
      console.log(`対象外（branch_idなし）: ${user.name ?? doc.id}`);
      skippedCount++;
      continue;
    }

    // branch_idから営業所名を取得
    const branchName = branchMap.get(user.branch_id);

    if (!branchName) {
      console.error(`営業所が見つかりません: ${user.name ?? doc.id}`);
      errorCount++;
      continue;
    }

    // branchフィールドだけを追加
    batch.update(doc.ref, {
      branch: branchName,
    });

    batchCount++;
    updatedCount++;

    // Firestoreのバッチ上限を考慮
    if (batchCount >= 450) {
      await batch.commit();
      batch = db.batch();
      batchCount = 0;
    }

    console.log(`${user.name}: ${branchName}`);
  }

  if (batchCount > 0) {
    await batch.commit();
  }

  console.log("----------------------------");
  console.log("営業所移行処理が完了しました。");
  console.log(`更新: ${updatedCount}件`);
  console.log(`対象外: ${skippedCount}件`);
  console.log(`確認が必要: ${errorCount}件`);
}

main().catch((error) => {
  console.error("移行エラー:", error);
  process.exitCode = 1;
});
