
import { db } from "../src/firebase.js";

async function main() {
  const names = [
    "前崎",
    "橋村",
    "吉村",
    "浜崎",
    "濱田",
    "前田",
    "製 (ｺｸﾞﾆ)",
    "販 (YMR)",
  ];

  const snapshot = await db
    .collection("visit_history")
    .where("user_name", "in", names)
    .get();

  const result = new Map<
    string,
    { user_id: string; count: number }
  >();

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const key = `${data.user_name} / ${data.user_id}`;

    const current = result.get(key) ?? {
      user_id: String(data.user_id ?? ""),
      count: 0,
    };

    current.count++;
    result.set(key, current);
  }

  console.log("===== 未解決担当者の履歴保存状況 =====");
  console.table(
    [...result.entries()].map(([key, value]) => ({
      担当者とID: key,
      件数: value.count,
    }))
  );
  console.log(`確認した履歴: ${snapshot.size} 件`);
}

main().catch((error) => {
  console.error("確認エラー:", error);
  process.exitCode = 1;
});
