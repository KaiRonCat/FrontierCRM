import fs from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const PROJECT_ID = "frontier-crm-auth";
const COLLECTION = "dealer_master";

const KEY_PATH =
  "/home/owner/frontier-crm-auth-firebase-adminsdk-fbsvc-7973e342fb.json";

const dealers = [
  "本社",
  "熊本営業所",
  "宮崎営業所",
  "鹿児島営業所",
  "川村",
  "スピーディ販売",
  "スピーディ",
  "スピーディ（その他）",
  "ほくつう",
  "販売店",
  "ハードウェア保守料",
  "契約終了",
];

async function main() {
  if (!fs.existsSync(KEY_PATH)) {
    throw new Error("サービスアカウントキーが見つかりません。");
  }

  const serviceAccount = JSON.parse(
    fs.readFileSync(KEY_PATH, "utf8")
  );

  initializeApp({
    credential: cert(serviceAccount),
    projectId: PROJECT_ID,
  });

  const db = getFirestore();
  const collection = db.collection(COLLECTION);

  // 既存ドキュメントを削除
  const existing = await collection.get();

  for (let i = 0; i < existing.docs.length; i += 450) {
    const batch = db.batch();

    for (const doc of existing.docs.slice(i, i + 450)) {
      batch.delete(doc.ref);
    }

    await batch.commit();
  }

  // 自動生成IDで新規登録
  const batch = db.batch();
  const registered = [];

  for (const name of dealers) {
    const ref = collection.doc();
    batch.set(ref, { name });
    registered.push({ id: ref.id, name });
  }

  await batch.commit();

  console.log("販売元マスター登録完了");
  console.log(`削除件数：${existing.size}`);
  console.log(`新規登録件数：${registered.length}`);

  for (const dealer of registered) {
    console.log(`${dealer.name}: ${dealer.id}`);
  }
}

main().catch(error => {
  console.error("登録エラー:", error);
  process.exitCode = 1;
});