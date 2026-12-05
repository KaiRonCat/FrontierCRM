import { db } from "./firebase.js";

async function main() {
  const collections = [
    "delivery_categories",
    "company_deliveries",
  ];

  for (const name of collections) {
    const snapshot = await db.collection(name).get();

    console.log(`\n===== ${name} =====`);
    console.log(`件数: ${snapshot.size}`);

    const fields = new Set<string>();

    for (const doc of snapshot.docs) {
      for (const key of Object.keys(doc.data())) {
        fields.add(key);
      }
    }

    console.log("\nフィールド一覧:");
    console.log([...fields].sort().join("\n"));

    const samples =
      name === "delivery_categories"
        ? snapshot.docs
        : snapshot.docs.slice(0, 3);

    for (const doc of samples) {
      console.log(`\nID: ${doc.id}`);
      console.log(
        JSON.stringify(doc.data(), null, 2)
      );
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });