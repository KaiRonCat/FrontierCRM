
import { db } from "../src/firebase.js";

function normalize(value: string): string {
  return value.trim().replace(/[（]/g, "(").replace(/[）]/g, ")").replace(/\s+/g, "").toLowerCase();
}

const targets = [
  { source: "sales", name: "前崎" },
  { source: "customer", name: "橋村" },
  { source: "customer", name: "吉村" },
  { source: "customer", name: "浜崎" },
  { source: "customer", name: "濱田" },
  { source: "customer", name: "前崎" },
  { source: "customer", name: "前田" },
  { source: "customer", name: "製 (ｺｸﾞﾆ)" },
  { source: "customer", name: "販 (YMR)" },
];

async function main() {
  const snapshot = await db.collection("users").get();

  const users = snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      nameShort: String(data.name_short ?? "").trim(),
      code: String(data.code ?? "").trim(),
      enabled: data.enabled === true,
    };
  });

  console.log("===== 未解決担当者とusersの照合結果 =====");

  for (const target of targets) {
    const matches = users.filter(
      (user) => normalize(user.nameShort) === normalize(target.name)
    );

    console.log(`\n【${target.source}】${target.name}`);

    if (matches.length === 0) {
      console.log("一致するusersなし");
      continue;
    }

    console.table(matches.map((user) => ({
      documentId: user.id,
      name_short: user.nameShort,
      code: user.code || "(空欄)",
      CDあり: user.code !== "",
      enabled: user.enabled,
    })));
  }
}

main().catch((error) => {
  console.error("確認エラー:", error);
  process.exitCode = 1;
});
