
import { db } from "../src/firebase.js";

async function main() {
  const users = await db.collection("users").get();

  const groups = new Map<string, string[]>();

  for (const doc of users.docs) {
    const code = doc.data().code;

    if (typeof code !== "string" || code === "") continue;

    const ids = groups.get(code) ?? [];
    ids.push(doc.id);
    groups.set(code, ids);
  }

  console.log("【usersの重複コード】");

  for (const [code, ids] of groups) {
    if (ids.length > 1) {
      console.log({ code, count: ids.length, documentIds: ids });
    }
  }

  console.log("\n【usersのコード未設定】");

  for (const doc of users.docs) {
    const code = doc.data().code;

    if (code == null || code === "") {
      console.log({ documentId: doc.id });
    }
  }

  console.log(`\nusers件数: ${users.size}`);
}

main().catch((error) => {
  console.error("コード確認エラー:", error);
  process.exitCode = 1;
});
