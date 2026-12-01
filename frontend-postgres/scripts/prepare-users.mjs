
import { readFileSync } from "node:fs";
import {
  initializeApp,
  cert,
} from "firebase-admin/app";
import {
  getAuth,
} from "firebase-admin/auth";
import {
  getFirestore,
} from "firebase-admin/firestore";

// Firebase Admin SDK 初期化
const serviceAccount = JSON.parse(
  readFileSync(
    "/home/owner/frontier-crm-auth-firebase-adminsdk-fbsvc-7973e342fb.json",
    "utf8"
  )
);

initializeApp({
  credential: cert(serviceAccount),
});

const auth = getAuth();
const db = getFirestore();

// 所属営業所名
const branchNames = {
  本社: "00 本社",
  熊本: "01 熊本営業所",
  宮崎: "02 宮崎営業所",
  鹿児島: "03 鹿児島営業所",
};

// 担当者データ
// IDとパスワードは登録しない
const users = [
  { code: "1", name: "大塚　義行", name_short: "大塚", email: "frontier.system.otsuka@gmail.com", role: "admin", enabled: true, branch: "本社", mobile: "090-4583-0109" },
  { code: "18", name: "大塚　健祐", name_short: "大塚（健）", email: "frontier.system.otsukak@gmail.com", role: "admin", enabled: true, branch: "本社", mobile: "090-7479-3047" },
  { code: "4", name: "吉川　義治", name_short: "吉川", email: "frontier.system.yoshikawa@gmail.com", role: "admin", enabled: true, branch: "本社", mobile: "080-5286-4459" },
  { code: "21", name: "大塚　忍", name_short: "大塚（忍）", email: "frontier.system.kitanozono@gmail.com", role: "admin", enabled: true, branch: "本社", mobile: "" },
  { code: "28", name: "本多  郁也", name_short: "本多", email: "frontier.system.honda@gmail.com", role: "admin", enabled: true, branch: "本社", mobile: "080-4317-9801" },
  { code: "32", name: "大野　恵加", name_short: "大野", email: "frontier.system.ohno@gmail.com", role: "admin", enabled: true, branch: "熊本", mobile: "090-3416-8691" },
  { code: "20", name: "照山  絵理", name_short: "照山", email: "frontier.system.teruyama@gmail.com", role: "admin", enabled: true, branch: "熊本", mobile: "080-3994-5616" },
  { code: "31", name: "家入  艦二", name_short: "家入", email: "frontier.system.ieiri@gmail.com", role: "admin", enabled: true, branch: "熊本", mobile: "090-1515-2856" },
  { code: "34", name: "石川　怜奈", name_short: "石川", email: "frontier.system.ishikawa@gmail.com", role: "admin", enabled: true, branch: "熊本", mobile: "090-6798-2664" },
  { code: "36", name: "久米　亮真", name_short: "久米", email: "frontier.system.kume@gmail.com", role: "admin", enabled: true, branch: "熊本", mobile: "070-2646-9166" },
  { code: "23", name: "福嶋　瞳", name_short: "福嶋", email: "frontier.system.fukushima@gmail.com", role: "admin", enabled: true, branch: "宮崎", mobile: "090-8769-3586" },
  { code: "33", name: "藤園　雅巳", name_short: "藤園", email: "frontier.system.fujizono@gmail.com", role: "admin", enabled: true, branch: "宮崎", mobile: "090-1885-7491" },
  { code: "38", name: "天野　恭輔", name_short: "天野", email: "frontier.system.amano@gmail.com", role: "admin", enabled: true, branch: "宮崎", mobile: "090-9534-7678" },
  { code: "17", name: "宮原", name_short: "宮原", email: "", role: "", enabled: false, branch: "宮崎", mobile: "" },
  { code: "26", name: "杉園　仁志", name_short: "杉園", email: "frontier.system.sugizono@gmail.com", role: "admin", enabled: true, branch: "鹿児島", mobile: "080-8953-8010" },
  { code: "29", name: "有賀　麻美", name_short: "有賀", email: "frontier.system.ueji@gmail.com", role: "admin", enabled: true, branch: "鹿児島", mobile: "080-8560-6483" },
  { code: "30", name: "鎌田　裕次", name_short: "鎌田", email: "", role: "", enabled: false, branch: "鹿児島", mobile: "" },
  { code: "33", name: "迫田", name_short: "迫田", email: "", role: "", enabled: false, branch: "鹿児島", mobile: "" },
];

async function main() {
  // 登録前に所属営業所名を確認
  for (const user of users) {
    if (!branchNames[user.branch]) {
      throw new Error(`所属営業所が見つかりません: ${user.branch}`);
    }
  }

  for (const user of users) {
    let firebaseUid = "";

    // 在職者のみFirebase Authenticationに登録
    if (user.enabled && user.email) {
      try {
        const existing = await auth.getUserByEmail(user.email);
        firebaseUid = existing.uid;
        console.log(`Authentication既存: ${user.email}`);
      } catch (error) {
        if (error.code !== "auth/user-not-found") {
          throw error;
        }

        const created = await auth.createUser({
          email: user.email,
          emailVerified: false,
          disabled: false,
        });

        firebaseUid = created.uid;
        console.log(`Authentication作成: ${user.email}`);
      }
    }

    // 同じ担当者が既に登録されていれば重複作成しない
    const existingDocs = await db.collection("users")
      .where("name", "==", user.name)
      .where("code", "==", user.code)
      .get();

    const data = {
      firebase_uid: firebaseUid,
      code: user.code,
      name: user.name,
      name_short: user.name_short,
      email: user.email,
      role: user.role,
      enabled: user.enabled,
      branch: branchNames[user.branch],
      mobile: user.mobile,
      updated_at: new Date(),
    };

    if (existingDocs.empty) {
      data.created_at = new Date();
      await db.collection("users").add(data);
      console.log(`Firestore登録: ${user.name}`);
    } else {
      await existingDocs.docs[0].ref.update(data);
      console.log(`Firestore更新: ${user.name}`);
    }
  }

  console.log("担当者登録処理が完了しました。");
}

main().catch((error) => {
  console.error("登録エラー:", error);
  process.exitCode = 1;
});
