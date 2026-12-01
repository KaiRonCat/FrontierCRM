import fs from "node:fs";
import { parse } from "csv-parse/sync";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

const PROJECT_ID = "frontier-crm-auth";
const COLLECTION = "cities";

const CSV_PATH =
  "/home/owner/apps/FrontierCRM/database/cities_source_utf8.csv";

const KEY_PATH =
  "/home/owner/frontier-crm-auth-firebase-adminsdk-fbsvc-7973e342fb.json";

const PLAN_PATH =
  "/home/owner/apps/FrontierCRM/database/cities_import_plan.json";

const EXPECTED_COUNT = 1919;
const BATCH_SIZE = 450;

function fail(message) {
  throw new Error(message);
}

function readCsv() {
  if (!fs.existsSync(CSV_PATH)) {
    fail(`CSVが見つかりません: ${CSV_PATH}`);
  }

  return parse(fs.readFileSync(CSV_PATH, "utf8"), {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    trim: true,
  });
}

function validateAndConvert(rows) {
  if (rows.length !== EXPECTED_COUNT) {
    fail(`CSV件数が違います: ${rows.length}件`);
  }

  const codes = new Set();
  const records = [];

  for (const row of rows) {
    const code = row["標準地域コード"];
    const prefecture = row["都道府県"];
    const groupName = row["政令市･郡･支庁･振興局等"];
    const cityName = row["市区町村"];

    if (!/^\d{5}$/.test(code ?? "")) {
      fail(`標準地域コードが不正です: ${code}`);
    }

    if (codes.has(code)) {
      fail(`標準地域コードが重複しています: ${code}`);
    }
    codes.add(code);

    if (!prefecture) {
      fail(`都道府県が空です: ${code}`);
    }

    // 市区町村欄が空の20件は、第三列の政令指定都市名を使用する。
    // それ以外は市区町村欄の名称を使用する。
    // 郡・支庁・振興局は親レコードとして扱わない。
    const name = cityName || groupName;

    if (!name) {
      fail(`市町村名を取得できません: ${code}`);
    }

    records.push({
      base_city_code: code,
      prefecture_code: code.slice(0, 2),
      name,
      parent_id: null,
      sales_area_id: null,
      user_id: null,
      enabled: true,
    });
  }

  if (codes.size !== EXPECTED_COUNT) {
    fail("標準地域コードの検証に失敗しました。");
  }

  return records;
}

function createOrLoadPlan(records, db) {
  if (fs.existsSync(PLAN_PATH)) {
    const plan = JSON.parse(fs.readFileSync(PLAN_PATH, "utf8"));

    if (
      plan.project_id !== PROJECT_ID ||
      plan.collection !== COLLECTION ||
      plan.status === "complete"
    ) {
      fail("保存済み登録計画を使用できません。");
    }

    if (plan.records.length !== EXPECTED_COUNT) {
      fail("保存済み登録計画の件数が違います。");
    }

    const csvCodes = new Set(records.map(r => r.base_city_code));
    const planCodes = new Set(plan.records.map(r => r.base_city_code));

    if (
      csvCodes.size !== planCodes.size ||
      [...csvCodes].some(code => !planCodes.has(code))
    ) {
      fail("CSVと保存済み登録計画の内容が一致しません。");
    }

    console.log("保存済み登録計画を使って再開します。");
    return plan;
  }

  const now = Date.now();

  const plannedRecords = records.map(record => ({
    id: db.collection(COLLECTION).doc().id,
    ...record,
  }));

  const plan = {
    project_id: PROJECT_ID,
    collection: COLLECTION,
    status: "in_progress",
    created_at_ms: now,
    updated_at_ms: now,
    records: plannedRecords,
  };

  fs.writeFileSync(
    PLAN_PATH,
    JSON.stringify(plan, null, 2),
    { flag: "wx" }
  );

  return plan;
}

async function register(db, plan) {
  const collection = db.collection(COLLECTION);

  // 登録計画にない既存データがあれば中止する。
  const existing = await collection.get();
  const plannedIds = new Set(plan.records.map(r => r.id));

  for (const doc of existing.docs) {
    if (!plannedIds.has(doc.id)) {
      fail(`登録計画にないデータがあります: ${doc.id}`);
    }
  }

  for (
    let start = 0;
    start < plan.records.length;
    start += BATCH_SIZE
  ) {
    const batch = db.batch();
    const chunk = plan.records.slice(start, start + BATCH_SIZE);

    for (const record of chunk) {
      batch.set(collection.doc(record.id), {
        parent_id: record.parent_id,
        prefecture_code: record.prefecture_code,
        base_city_code: record.base_city_code,
        name: record.name,
        sales_area_id: record.sales_area_id,
        user_id: record.user_id,
        enabled: record.enabled,
        created_at: Timestamp.fromMillis(plan.created_at_ms),
        updated_at: Timestamp.fromMillis(plan.updated_at_ms),
      });
    }

    await batch.commit();

    console.log(
      `${Math.min(start + chunk.length, plan.records.length)} / ${plan.records.length} 件`
    );
  }
}

async function verify(db, plan) {
  const snapshot = await db.collection(COLLECTION).get();

  if (snapshot.size !== EXPECTED_COUNT) {
    fail(`登録件数が一致しません: ${snapshot.size}件`);
  }

  const actual = new Map(
    snapshot.docs.map(doc => [doc.id, doc.data()])
  );

  for (const record of plan.records) {
    const data = actual.get(record.id);

    if (!data) {
      fail(`登録データがありません: ${record.base_city_code}`);
    }

    if (
      data.base_city_code !== record.base_city_code ||
      data.prefecture_code !== record.prefecture_code ||
      data.name !== record.name ||
      data.parent_id !== null ||
      data.sales_area_id !== null ||
      data.user_id !== null ||
      data.enabled !== true ||
      !(data.created_at instanceof Timestamp) ||
      !(data.updated_at instanceof Timestamp)
    ) {
      fail(`登録内容が一致しません: ${record.base_city_code}`);
    }
  }

  console.log("登録内容の検証に成功しました。");
  console.log(`登録件数: ${snapshot.size}件`);
}

async function main() {
  if (!fs.existsSync(KEY_PATH)) {
    fail("Firebase Admin SDKのキーが見つかりません。");
  }

  const serviceAccount = JSON.parse(
    fs.readFileSync(KEY_PATH, "utf8")
  );

  if (serviceAccount.project_id !== PROJECT_ID) {
    fail("FirebaseプロジェクトIDが一致しません。");
  }

  const records = validateAndConvert(readCsv());

  console.log("CSV検証成功");
  console.log(`登録予定: ${records.length}件`);
  console.log("parent_id: 全件 null（CRMで地区を登録するときに設定）");

  const app = initializeApp({
    credential: cert(serviceAccount),
    projectId: PROJECT_ID,
  });

  try {
    const db = getFirestore(app);
    const plan = createOrLoadPlan(records, db);

    await register(db, plan);
    await verify(db, plan);

    plan.status = "complete";
    plan.completed_at = new Date().toISOString();

    fs.writeFileSync(PLAN_PATH, JSON.stringify(plan, null, 2));

    console.log("市町村マスターの登録が完了しました。");
  } finally {
    await app.delete();
  }
}

main().catch(error => {
  console.error("エラー:", error.message);
  process.exitCode = 1;
});
