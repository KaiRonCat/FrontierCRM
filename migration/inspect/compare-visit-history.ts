
import { prepareMigrationData } from "../src/migration/prepare-migration-data.js";
import { customerDb, salesDb, mappingDb } from "../src/database.js";
import { db } from "../src/firebase.js";

function normalizeDate(value: any): string {
  if (value == null) return "";

  const date =
    typeof value.toDate === "function"
      ? value.toDate()
      : value instanceof Date
        ? value
        : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toISOString();
}

function normalizeText(value: any): string {
  return value == null ? "" : String(value).trim();
}

function makeKey(data: {
  history_type: string;
  date: string;
  category: string;
  inquiry: string;
  content: string;
  user_id: string;
  user_name: string;
  created_at: string;
}): string {
  return JSON.stringify([
    data.history_type,
    data.date,
    data.category,
    data.inquiry,
    data.content,
    data.user_id,
    data.user_name,
    data.created_at,
  ]);
}

async function main() {
  try {
    console.log("===== MySQL訪問履歴を再変換 =====");

    const migrationData = await prepareMigrationData();
    const expectedVisits = migrationData.visits;

    console.log(`MySQL変換件数: ${expectedVisits.length}`);

    const visitsSnapshot = await db
      .collection("visit_history")
      .get();

    console.log(`Firestore訪問履歴数: ${visitsSnapshot.size}`);

    const expectedCounts = new Map<string, number>();
    const actualCounts = new Map<string, number>();

    for (const visit of expectedVisits) {
      const key = makeKey({
        history_type: visit.historyType,
        date: normalizeDate(visit.date),
        category: normalizeText(visit.category),
        inquiry: "",
        content: normalizeText(visit.content),
        user_id: normalizeText(visit.userId),
        user_name: normalizeText(visit.userName),
        created_at: normalizeDate(visit.createdAt),
      });

      expectedCounts.set(
        key,
        (expectedCounts.get(key) ?? 0) + 1
      );
    }

    for (const doc of visitsSnapshot.docs) {
      const data = doc.data();

      const key = makeKey({
        history_type: normalizeText(data.history_type),
        date: normalizeDate(data.date),
        category: normalizeText(data.category),
        inquiry: normalizeText(data.inquiry),
        content: normalizeText(data.content),
        user_id: normalizeText(data.user_id),
        user_name: normalizeText(data.user_name),
        created_at: normalizeDate(data.created_at),
      });

      actualCounts.set(
        key,
        (actualCounts.get(key) ?? 0) + 1
      );
    }

    let missingCount = 0;
    let extraCount = 0;

    const missingSamples: string[] = [];
    const extraSamples: string[] = [];

    for (const [key, expectedCount] of expectedCounts) {
      const actualCount = actualCounts.get(key) ?? 0;

      if (expectedCount > actualCount) {
        const difference = expectedCount - actualCount;
        missingCount += difference;

        if (missingSamples.length < 10) {
          missingSamples.push(
            `不足 ${difference}件: ${key}`
          );
        }
      }
    }

    for (const [key, actualCount] of actualCounts) {
      const expectedCount = expectedCounts.get(key) ?? 0;

      if (actualCount > expectedCount) {
        const difference = actualCount - expectedCount;
        extraCount += difference;

        if (extraSamples.length < 10) {
          extraSamples.push(
            `余分 ${difference}件: ${key}`
          );
        }
      }
    }

    console.log("\n===== 訪問履歴の照合結果 =====");
    console.log(`MySQL変換件数: ${expectedVisits.length}`);
    console.log(`Firestore登録件数: ${visitsSnapshot.size}`);
    console.log(`不足件数: ${missingCount}`);
    console.log(`余分な件数: ${extraCount}`);

    if (missingSamples.length > 0) {
      console.log("\n===== Firestoreに不足しているデータ（最大10件） =====");
      missingSamples.forEach(console.log);
    }

    if (extraSamples.length > 0) {
      console.log("\n===== Firestoreに余分なデータ（最大10件） =====");
      extraSamples.forEach(console.log);
    }

    if (
      missingCount === 0 &&
      extraCount === 0 &&
      expectedVisits.length === visitsSnapshot.size
    ) {
      console.log("\n判定: 対象項目は全件一致");
    } else {
      console.log("\n判定: 不一致あり");
    }
  } finally {
    await Promise.all([
      customerDb.end(),
      salesDb.end(),
      mappingDb.end(),
    ]);
  }
}

main().catch((error) => {
  console.error("検証エラー:", error);
  process.exitCode = 1;
});
