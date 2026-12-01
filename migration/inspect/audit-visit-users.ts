
import { db } from "../src/firebase.js";

async function main() {
  const [usersSnapshot, visitsSnapshot] = await Promise.all([
    db.collection("users").get(),
    db.collection("visit_history").get(),
  ]);

  const users = new Map(
    usersSnapshot.docs.map((doc) => [
      doc.id,
      String(doc.data().name_short ?? "").trim(),
    ])
  );

  let blankId = 0;
  let blankName = 0;
  let invalidUserId = 0;
  let nameMismatch = 0;

  const blankIdNames = new Map<string, number>();
  const invalidIds = new Set<string>();
  const mismatches: string[] = [];

  for (const doc of visitsSnapshot.docs) {
    const data = doc.data();
    const userId = String(data.user_id ?? "").trim();
    const userName = String(data.user_name ?? "").trim();

    if (!userId) {
      blankId++;

      if (!userName) blankName++;

      blankIdNames.set(userName, (blankIdNames.get(userName) ?? 0) + 1);
      continue;
    }

    if (!users.has(userId)) {
      invalidUserId++;
      invalidIds.add(userId);
      continue;
    }

    if (users.get(userId) !== userName) {
      nameMismatch++;
      mismatches.push(
        `履歴ID=${doc.id}, user_name=${userName}, users.name_short=${users.get(userId)}`
      );
    }
  }

  console.log("===== 訪問履歴の担当者データ検証 =====");
  console.log(`履歴総数: ${visitsSnapshot.size}`);
  console.log(`user_id空欄: ${blankId}`);
  console.log(`user_id空欄かつuser_name空欄: ${blankName}`);
  console.log(`存在しないuser_id: ${invalidUserId}`);
  console.log(`user_name不一致: ${nameMismatch}`);

  console.log("\n===== user_id空欄の担当者別件数 =====");
  console.table(
    [...blankIdNames.entries()].map(([name, count]) => ({
      user_name: name,
      件数: count,
    }))
  );

  if (invalidIds.size) {
    console.log("\n===== 存在しないuser_id =====");
    console.table([...invalidIds].map((id) => ({ user_id: id })));
  }

  if (mismatches.length) {
    console.log("\n===== user_name不一致 =====");
    mismatches.forEach(console.log);
  }
}

main().catch((error) => {
  console.error("検証エラー:", error);
  process.exitCode = 1;
});
