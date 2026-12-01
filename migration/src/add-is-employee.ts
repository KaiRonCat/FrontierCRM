import { db } from "./firebase.js";

async function addIsEmployee(): Promise<void> {
  const snapshot = await db.collection("users").get();

  if (snapshot.empty) {
    console.log("対象となる社員データがありません。");
    return;
  }

  const batch = db.batch();

  snapshot.docs.forEach((doc) => {
    batch.update(doc.ref, {
      is_employee: true,
    });
  });

  await batch.commit();

  console.log(`完了：${snapshot.size} 件に is_employee: true を追加しました。`);
}

addIsEmployee().catch((error) => {
  console.error("更新エラー:", error);
  process.exitCode = 1;
});
