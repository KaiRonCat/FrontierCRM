import fs from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

const PROJECT_ID = "frontier-crm-auth";
const KEY_PATH =
  "/home/owner/frontier-crm-auth-firebase-adminsdk-fbsvc-7973e342fb.json";

const COLLECTION = "delivery_categories";

const serviceAccount = JSON.parse(
  fs.readFileSync(KEY_PATH, "utf8")
);

initializeApp({
  credential: cert(serviceAccount),
  projectId: PROJECT_ID,
});

const db = getFirestore();
const collection = db.collection(COLLECTION);

const categories = [
  "整備ソフト",
  "鈑金ソフト",
  "ハードウェア",
  "ハードウェア付属品",
  "消耗品",
  "ソフトウェア保守",
  "ハードウェア保守",
  "その他",
];

const showFields = [
  "show_item_name",
  "show_delivery_date",
  "show_maker",
  "show_software_id",
  "show_model_number",
  "show_serial_number",
  "show_start_date",
  "show_years",
  "show_end_date",
  "show_contract_type",
  "show_fee_type",
  "show_amount",
  "show_has_maintenance",
  "show_ownership",
  "show_memo",
];

async function main() {
  const snapshot = await collection.get();

  const existingNames = new Set(
    snapshot.docs.map((doc) => doc.data().category_name)
  );

  const batch = db.batch();
  const now = Timestamp.now();
  let count = 0;

  categories.forEach((categoryName, index) => {
    if (existingNames.has(categoryName)) {
      console.log(`登録済みのためスキップ: ${categoryName}`);
      return;
    }

    const ref = collection.doc();

    const data = {
      category_name: categoryName,
      sort_no: index + 1,
      created_at: now,
      updated_at: now,
    };

    showFields.forEach((field) => {
      data[field] = true;
    });

    batch.set(ref, data);
    count++;
  });

  if (count > 0) {
    await batch.commit();
  }

  console.log(`新規登録件数: ${count}`);
  console.log("処理が完了しました。");
}

main().catch((error) => {
  console.error("エラー:", error);
  process.exit(1);
});