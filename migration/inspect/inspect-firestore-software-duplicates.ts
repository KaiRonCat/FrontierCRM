import { db } from "../src/firebase.js";

async function main() {
  const snapshot = await db.collection("software").get();

  const grouped = new Map<number, Array<{
    documentId: string;
    name: unknown;
    maker: unknown;
  }>>();

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const code = Number(data.code);

    const items = grouped.get(code) ?? [];
    items.push({
      documentId: doc.id,
      name: data.name,
      maker: data.maker,
    });
    grouped.set(code, items);
  }

  console.log("Firestore software の重複コード");

  let duplicateCount = 0;

  for (const [code, items] of grouped) {
    if (items.length <= 1) continue;

    duplicateCount++;
    console.log({ code, count: items.length, items });
  }

  console.log(`重複コード数: ${duplicateCount}`);
}

main().catch((error) => {
  console.error("重複確認エラー:", error);
  process.exitCode = 1;
});