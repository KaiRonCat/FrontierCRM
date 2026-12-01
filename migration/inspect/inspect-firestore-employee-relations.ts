import { db } from "../src/firebase.js";

async function main() {
  const [employees, users, accounts] = await Promise.all([
    db.collection("employee_directory").get(),
    db.collection("users").get(),
    db.collection("user_accounts").get(),
  ]);

  const employeeCodes = new Set(
    employees.docs
      .map((doc) => doc.data().code)
      .filter((code) => typeof code === "string" && code !== "")
  );

  const userCodes = new Set(
    users.docs
      .map((doc) => doc.data().code)
      .filter((code) => typeof code === "string" && code !== "")
  );

  const userDocumentIds = new Set(users.docs.map((doc) => doc.id));

  const matchedEmployeeCodes = [...userCodes].filter((code) =>
    employeeCodes.has(code)
  );

  const unmatchedUserCodes = [...userCodes].filter(
    (code) => !employeeCodes.has(code)
  );

  const matchedAccounts = accounts.docs.filter((doc) => {
    const userId = doc.data().user_id;
    return typeof userId === "string" && userDocumentIds.has(userId);
  });

  const unmatchedAccounts = accounts.docs.filter((doc) => {
    const userId = doc.data().user_id;
    return typeof userId !== "string" || !userDocumentIds.has(userId);
  });

  console.log("Firestore 従業員関連データの紐付け確認");

  console.log("\n【employee_directory.code と users.code】");
  console.log(`employee_directory のコード数: ${employeeCodes.size}`);
  console.log(`users のコード数: ${userCodes.size}`);
  console.log(`一致するコード数: ${matchedEmployeeCodes.length}`);
  console.log(`一致しない users のコード数: ${unmatchedUserCodes.length}`);

  console.log("\n【users と user_accounts】");
  console.log(`users のドキュメント数: ${users.size}`);
  console.log(`user_accounts の件数: ${accounts.size}`);
  console.log(`user_id の参照先が存在する件数: ${matchedAccounts.length}`);
  console.log(`user_id の参照先が存在しない件数: ${unmatchedAccounts.length}`);
}

main().catch((error) => {
  console.error("従業員関連の紐付け確認エラー:", error);
  process.exitCode = 1;
});