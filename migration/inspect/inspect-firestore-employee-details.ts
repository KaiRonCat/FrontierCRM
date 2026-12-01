
import { db } from "../src/firebase.js";

const duplicateIds = [
  "etRsAlk8t3IixqPlD6V8",
  "fNskI9275tm9NNRp9dJe",
];

const usersOnlyIds = [
  "G77YddqQfpGFWfH0Zhjj",
  "S1ptuHoUqm12GgG8paKW",
  "qOa4vWXrrSA8ej8Eg99I",
];

const employeeNoCodeIds = [
  "32curJI2DhHPCDkwMq9j",
  "LgOiIVNfJVJkU4W4EG7N",
  "ZiYcUybzo763opJzOvt3",
  "b3KLCGdDbL1K2OER4UG0",
  "qHk3OQAWOn69I6c5F2kH",
  "rFceXmcgQLf8MxVGmr7a",
  "sWPoP3urJPuK4jwIy93A",
  "sdDDnpxEP0WSlYZN8Z2J",
];

function formatData(data: FirebaseFirestore.DocumentData) {
  return JSON.parse(
    JSON.stringify(data, (_key, value) => {
      if (value && typeof value.toDate === "function") {
        return value.toDate().toISOString();
      }
      return value;
    }),
  );
}

async function main() {
  const allIds = [
    ...duplicateIds,
    ...usersOnlyIds,
    ...employeeNoCodeIds,
  ];

  console.log("\n【users】");

  for (const id of allIds) {
    const doc = await db.collection("users").doc(id).get();

    if (doc.exists) {
      console.log({
        documentId: doc.id,
        data: formatData(doc.data()!),
      });
    }
  }

  console.log("\n【該当するuser_accounts】");

  const accountIds = [...duplicateIds, ...usersOnlyIds];

  const accounts = await db
    .collection("user_accounts")
    .where("user_id", "in", accountIds)
    .get();

  for (const doc of accounts.docs) {
    console.log({
      documentId: doc.id,
      data: formatData(doc.data()),
    });
  }

  console.log(`\nuser_accounts該当件数: ${accounts.size}`);
}

main().catch((error) => {
  console.error("従業員データ詳細確認エラー:", error);
  process.exitCode = 1;
});
