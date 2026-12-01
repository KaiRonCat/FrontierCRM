
import { customerDb, salesDb } from "../database.js";
import { convertOfficeNotices } from "./convert-office-notices.js";
import { writeOfficeNotices } from "./write-office-notices.js";

async function main(): Promise<void> {
  try {
    console.log("連絡事項を読み込んでいます...");

    const notices = await convertOfficeNotices();

    console.log(`変換完了: ${notices.length}件`);

    await writeOfficeNotices(notices);
  } finally {
    await Promise.all([
      customerDb.end(),
      salesDb.end(),
    ]);
  }
}

main().catch((error: unknown) => {
  console.error("連絡事項の移行に失敗しました。");
  console.error(error);
  process.exitCode = 1;
});
