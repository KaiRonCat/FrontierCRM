import { FieldValue } from "firebase-admin/firestore";
import { db } from "./firebase.js";

async function splitUsers() {
  const snapshot = await db.collection("users").get();

  // UIDの重複があれば、変更前に中止する
  const uidToUserId = new Map<string, string>();

  for (const doc of snapshot.docs) {
    const uid = String(doc.data().firebase_uid ?? "").trim();

    if (!uid) continue;

    const existingUserId = uidToUserId.get(uid);

    if (existingUserId) {
      throw new Error(
        `Firebase UIDが重複しています: ${uid} / ${existingUserId} / ${doc.id}`
      );
    }

    uidToUserId.set(uid, doc.id);
  }

  console.log(`対象社員数: ${snapshot.size}`);
  console.log(`アカウント登録対象: ${uidToUserId.size}`);

  // 1バッチあたり最大400操作に分割
  let batch = db.batch();
  let operationCount = 0;
  let batchCount = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const uid = String(data.firebase_uid ?? "").trim();

    if (uid) {
      const accountData: Record<string, unknown> = {
        user_id: doc.id,
      };

      if (typeof data.email === "string") {
        accountData.email = data.email;
      }
      if (typeof data.role === "string") {
        accountData.role = data.role;
      }
      if (typeof data.mobile === "string") {
        accountData.mobile = data.mobile;
      }

      batch.set(
        db.collection("user_accounts").doc(uid),
        accountData,
        { merge: true }
      );
      operationCount++;
    }

    // 社員マスターからアカウント情報を取り除く
    batch.update(doc.ref, {
      firebase_uid: FieldValue.delete(),
      email: FieldValue.delete(),
      role: FieldValue.delete(),
      mobile: FieldValue.delete(),
    });
    operationCount++;

    if (operationCount >= 400) {
      await batch.commit();
      batchCount++;
      console.log(`処理済みバッチ: ${batchCount}`);

      batch = db.batch();
      operationCount = 0;
    }
  }

  if (operationCount > 0) {
    await batch.commit();
    batchCount++;
  }

  console.log("users と user_accounts の分割が完了しました。");
}

splitUsers().catch((error) => {
  console.error("分割に失敗しました:", error);
  process.exitCode = 1;
});