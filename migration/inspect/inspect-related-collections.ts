import { db } from "../src/firebase.js";

async function main() {
  for (const name of ["company_vpn", "files", "schedules"]) {
    const result = await db.collection(name).count().get();
    console.log(`${name}: ${result.data().count} 件`);
  }
}

main().catch((error) => {
  console.error("確認エラー:", error);
  process.exitCode = 1;
});
