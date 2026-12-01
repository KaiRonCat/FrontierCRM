import { db } from "../src/firebase.js";

function getType(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";

  if (Array.isArray(value)) return "array";

  if (typeof value === "object") {
    if (
      typeof (value as any).toDate === "function"
    ) {
      return "Timestamp";
    }

    return "object";
  }

  return typeof value;
}

async function inspectCollection(name: string) {
  const snapshot = await db.collection(name).limit(3).get();

  console.log(`\n===== ${name} =====`);
  console.log(`確認できた件数（最大3件）: ${snapshot.size}`);

  for (const doc of snapshot.docs) {
    const data = doc.data();

    console.log(`\nドキュメントID: ${doc.id}`);

    console.table(
      Object.entries(data).map(([field, value]) => ({
        項目名: field,
        データ型: getType(value),
      }))
    );
  }
}

async function main() {
  await inspectCollection("companies");
  await inspectCollection("company_deliveries");
  await inspectCollection("company_legacy_data");
}

main().catch((error) => {
  console.error("会社関連コレクション確認エラー:", error);
  process.exitCode = 1;
});