import { db } from "./firebase.js";

async function addVisitUserName(): Promise<void> {
  const visits = await db.collection("visit_history").get();

  let batch = db.batch();
  let count = 0;

  for (const visit of visits.docs) {
    const userId = String(visit.data().user_id ?? "");
    let userName = "";

    if (userId) {
      const user = await db.collection("users").doc(userId).get();

      if (user.exists) {
        userName = String(user.data()?.name_short ?? "");
      }
    }

    batch.update(visit.ref, {
      user_name: userName,
    });

    count++;

    if (count % 400 === 0) {
      await batch.commit();
      batch = db.batch();
    }
  }

  if (count % 400 !== 0) {
    await batch.commit();
  }

  console.log(`${count}件のvisit_historyにuser_nameを追加しました。`);
}

addVisitUserName().catch((error) => {
  console.error("更新エラー:", error);
  process.exitCode = 1;
});