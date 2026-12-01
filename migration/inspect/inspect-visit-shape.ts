
import { prepareMigrationData } from "../src/migration/prepare-migration-data.js";
import { customerDb, salesDb, mappingDb } from "../src/database.js";
import { db } from "../src/firebase.js";

async function main() {
  try {
    const migrationData = await prepareMigrationData();

    const [companiesSnapshot, visitsSnapshot] = await Promise.all([
      db.collection("companies").get(),
      db.collection("visit_history").limit(1).get(),
    ]);

    const expected = migrationData.visits[0];

    if (!expected) {
      throw new Error("MySQL変換データがありません。");
    }

    const company = companiesSnapshot.docs.find(
      (doc) =>
        String(doc.data().party_id ?? "").trim() ===
        String(expected.mergedCompanyId)
    );

    const actualDoc = visitsSnapshot.docs[0];

    console.log("===== MySQL変換データの項目 =====");
    console.log({
      mergedCompanyId: expected.mergedCompanyId,
      historyType: expected.historyType,
      date: expected.date,
      category: expected.category,
      content: expected.content,
      userId: expected.userId,
      userName: expected.userName,
      createdAt: expected.createdAt,
    });

    console.log("\n===== Firestore会社データの項目 =====");
    console.log(
      company
        ? { documentId: company.id, fields: Object.keys(company.data()) }
        : "対応する会社が見つかりません"
    );

    console.log("\n===== Firestore訪問履歴の項目 =====");
    console.log(
      actualDoc
        ? {
            documentId: actualDoc.id,
            fields: Object.keys(actualDoc.data()),
            data: actualDoc.data(),
          }
        : "訪問履歴がありません"
    );
  } finally {
    await Promise.all([
      customerDb.end(),
      salesDb.end(),
      mappingDb.end(),
    ]);
  }
}

main().catch((error) => {
  console.error("確認エラー:", error);
  process.exitCode = 1;
});
