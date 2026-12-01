
import { db } from "../src/firebase.js";

async function main() {
  const parentId = "kJEvfnSFVXwgZ2Vqqz1s";

  const snapshot = await db
    .collection("cities")
    .doc(parentId)
    .get();

  if (!snapshot.exists) {
    console.log("参照先の市区町村が見つかりません:", parentId);
    return;
  }

  console.log({
    documentId: snapshot.id,
    ...snapshot.data(),
  });
}

main().catch((error) => {
  console.error("親市区町村確認エラー:", error);
  process.exitCode = 1;
});
