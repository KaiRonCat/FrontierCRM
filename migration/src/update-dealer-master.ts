import { db } from "./firebase.js";

const dealers = [
  { name: "本社", sort_no: 1, is_internal: true },
  { name: "熊本営業所", sort_no: 2, is_internal: true },
  { name: "宮崎営業所", sort_no: 3, is_internal: true },
  { name: "鹿児島営業所", sort_no: 4, is_internal: true },
  { name: "スピーディ販売", sort_no: 5, is_internal: false },
  { name: "契約終了", sort_no: 6, is_internal: false },
  { name: "販売店", sort_no: 7, is_internal: false },
  { name: "ほくつう", sort_no: 8, is_internal: false },
  { name: "スピーディ", sort_no: 9, is_internal: false },
  { name: "ハードウェア保守料", sort_no: 10, is_internal: false },
  { name: "川村", sort_no: 11, is_internal: false },
  { name: "スピーディ（その他）", sort_no: 12, is_internal: false },
];

async function main() {
  const collection = db.collection("dealer_master");
  const snapshot = await collection.get();

  // 件数確認
  if (snapshot.size !== dealers.length) {
    throw new Error(
      `件数が一致しません。Firestore: ${snapshot.size}件`
    );
  }

  const batch = db.batch();

  // 名称照合
  for (const dealer of dealers) {
    const matches = snapshot.docs.filter(
      (doc) => doc.data().name === dealer.name
    );

    if (matches.length !== 1) {
      throw new Error(
        `名称が一致しない、または重複しています: ${dealer.name}`
      );
    }

    batch.update(matches[0]!.ref, {
      sort_no: dealer.sort_no,
      is_internal: dealer.is_internal,
    });
  }

  // 全件一致した場合のみ一括更新
  await batch.commit();

  // 更新結果確認
  const updated = await collection
    .orderBy("sort_no")
    .get();

  console.table(
    updated.docs.map((doc) => ({
      id: doc.id,
      name: doc.data().name,
      sort_no: doc.data().sort_no,
      is_internal: doc.data().is_internal,
    }))
  );

  console.log("dealer_master の更新が完了しました。");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});