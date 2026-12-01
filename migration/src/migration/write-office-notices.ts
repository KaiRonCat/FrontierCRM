
import { db } from "../firebase.js";
import type { OfficeNotice } from "./convert-office-notices.js";

export async function writeOfficeNotices(
  notices: OfficeNotice[]
): Promise<void> {
  const batch = db.batch();

  for (const notice of notices) {
    const docRef = db.collection("office_notices").doc();

    batch.set(docRef, {
      office: notice.office,
      text: notice.text,
      created_at: new Date(),
    });
  }

  await batch.commit();

  console.log(`office_notices 登録完了: ${notices.length}件`);
}
