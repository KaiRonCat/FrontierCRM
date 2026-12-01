
import process from "node:process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { initializeApp, cert } from "firebase-admin/app";
import {
  getFirestore,
  FieldValue,
} from "firebase-admin/firestore";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "../..");
const adminApiDir = path.join(projectRoot, "admin-api");

// 既存のadmin-api/.envを読み込む
process.loadEnvFile(path.join(adminApiDir, ".env"));

const projectId =
  process.env.FIREBASE_PROJECT_ID ||
  "frontier-crm-auth";

const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;

if (!serviceAccountPath) {
  throw new Error("FIREBASE_SERVICE_ACCOUNT_PATH が設定されていません。");
}

// 相対パスの場合はadmin-apiを基準にする
const credentialPath = path.isAbsolute(serviceAccountPath)
  ? serviceAccountPath
  : path.resolve(adminApiDir, serviceAccountPath);

if (!fs.existsSync(credentialPath)) {
  throw new Error("サービスアカウントファイルが見つかりません。");
}

const serviceAccount = JSON.parse(
  fs.readFileSync(credentialPath, "utf8")
);

initializeApp({
  credential: cert(serviceAccount),
  projectId,
});

const db = getFirestore();
const apply = process.argv.includes("--apply");

const salesAreas = [
  // 熊本県
  { prefecture_code: "43", name: "県北地区" },
  { prefecture_code: "43", name: "阿蘇地区" },
  { prefecture_code: "43", name: "熊本地区" },
  { prefecture_code: "43", name: "県央地区" },
  { prefecture_code: "43", name: "県南地区" },
  { prefecture_code: "43", name: "天草地区" },

  // 宮崎県
  { prefecture_code: "45", name: "県央地区" },
  { prefecture_code: "45", name: "県西地区" },
  { prefecture_code: "45", name: "県北地区" },

  // 鹿児島県
  { prefecture_code: "46", name: "指宿・南九州地区" },
  { prefecture_code: "46", name: "鹿児島市地区" },
  { prefecture_code: "46", name: "川内・串木野地区" },
  { prefecture_code: "46", name: "北薩地区" },
  { prefecture_code: "46", name: "霧島北・伊佐地区" },
  { prefecture_code: "46", name: "霧島南・姶良地区" },
  { prefecture_code: "46", name: "曽於地区" },
  { prefecture_code: "46", name: "垂水・鹿屋地区" },
  { prefecture_code: "46", name: "種子・屋久地区" },
  { prefecture_code: "46", name: "奄美地区" },

  // 大分県
  { prefecture_code: "44", name: "県北地区" },
  { prefecture_code: "44", name: "県央地区" },
  { prefecture_code: "44", name: "大分地区" },
  { prefecture_code: "44", name: "県西地区" },
  { prefecture_code: "44", name: "県南地区" },
];

async function main() {
  console.log(`登録予定：${salesAreas.length}件`);
  console.log(apply ? "登録モード" : "確認モード");
  console.log("");

  const collectionRef = db.collection("sales_areas");

  let added = 0;
  let skipped = 0;

  for (const [index, area] of salesAreas.entries()) {
    const existing = await collectionRef
      .where("prefecture_code", "==", area.prefecture_code)
      .where("name", "==", area.name)
      .limit(1)
      .get();

    if (!existing.empty) {
      console.log(`スキップ：${area.prefecture_code} ${area.name}`);
      skipped++;
      continue;
    }

    const sortOrder =
      salesAreas
        .slice(0, index)
        .filter(
          (item) => item.prefecture_code === area.prefecture_code
        ).length + 1;

    console.log(`登録予定：${area.prefecture_code} ${area.name}`);

    if (apply) {
      await collectionRef.add({
        prefecture_code: area.prefecture_code,
        name: area.name,
        memo: "",
        enabled: true,
        sort_order: sortOrder,
        created_at: FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp(),
      });
      added++;
    }
  }

  console.log("");
  console.log(`登録：${added}件`);
  console.log(`重複スキップ：${skipped}件`);

  if (!apply) {
    console.log("");
    console.log("確認のみです。登録するには --apply を付けてください。");
  }
}

main().catch((error) => {
  console.error("営業エリア登録エラー:", error.message);
  process.exit(1);
});
