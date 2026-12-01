
import { db } from "../src/firebase.js";

const collections = [
  "users",
  "user_accounts",
];

function getType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";

  if (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { toDate?: unknown }).toDate === "function"
  ) {
    return "timestamp";
  }

  return typeof value;
}

async function main() {
  for (const collectionName of collections) {
    const snapshot = await db.collection(collectionName).get();
    const fields = new Map<string, Map<string, number>>();

    for (const doc of snapshot.docs) {
      for (const [field, value] of Object.entries(doc.data())) {
        if (!fields.has(field)) {
          fields.set(field, new Map());
        }

        const types = fields.get(field)!;
        const type = getType(value);
        types.set(type, (types.get(type) ?? 0) + 1);
      }
    }

    console.log(`\n【${collectionName}】`);
    console.log(`件数: ${snapshot.size}`);

    for (const [field, types] of fields) {
      console.log({
        field,
        types: Object.fromEntries(types),
      });
    }
  }
}

main().catch((error) => {
  console.error("Firestore調査エラー:", error);
  process.exitCode = 1;
});
