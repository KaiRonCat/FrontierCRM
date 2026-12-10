import { db } from "./firebase.js";

async function main(): Promise<void> {
  const snapshot = await db.collection("software").get();

  const targets = snapshot.docs.filter(
    (doc) => doc.data().visible === undefined
  );

  if (targets.length === 0) {
    console.log("更新対象はありません。");
    return;
  }

  for (let i = 0; i < targets.length; i += 500) {
    const batch = db.batch();

    for (const doc of targets.slice(i, i + 500)) {
      batch.update(doc.ref, {
        visible: true,
      });
    }

    await batch.commit();
  }

  console.log(`全件数: ${snapshot.size} 件`);
  console.log(`更新件数: ${targets.length} 件`);
  console.log(`変更なし: ${snapshot.size - targets.length} 件`);
  console.log("visible の追加が完了しました。");
}

main().catch((error) => {
  console.error("ソフトマスター更新エラー:", error);
  process.exitCode = 1;
});
