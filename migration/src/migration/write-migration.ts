
import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { db } from "../firebase.js";

import type { ConvertedCompany } from "./convert-companies.js";
import type { ConvertedContact } from "./convert-contacts.js";
import type { ConvertedLegacyData } from "./convert-legacy-data.js";
import type { ConvertedVisit } from "./convert-visits.js";
import type { ConvertedDelivery } from "./convert-deliveries.js";

type MigrationData = {
  companies: ConvertedCompany[];
  contacts: ConvertedContact[];
  legacyData: ConvertedLegacyData[];
  deliveries: ConvertedDelivery[];
  visits: ConvertedVisit[];
};

type CompanyIdMap = Map<number, string>;

const BATCH_LIMIT = 400;

const MIGRATION_COLLECTIONS = [
  "company_legacy_data",
  "company_contacts",
  "company_deliveries",
  "visit_history",
  "companies",
];

const DELIVERY_CATEGORY_IDS: Record<string, string> = {
  repair: "LhasDeG41IAVla8voERP",
  bodywork: "l7LyP6nJvzfscf8DzNbd",
};

function makeId(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function clean(value: unknown): unknown {
  if (value instanceof Date) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(clean);
  }

  if (value !== null && typeof value === "object") {
    const result: Record<string, unknown> = {};

    for (const [key, item] of Object.entries(value)) {
      if (item !== undefined) {
        result[key] = clean(item);
      }
    }

    return result;
  }

  return value;
}

// Firestoreのソフトウェアマスターから名称とドキュメントIDの対応を取得
async function loadSoftwareIdMap(): Promise<Map<string, string>> {
  const snapshot = await db
    .collection("software")
    .orderBy("code", "asc")
    .get();

  const mapping = new Map<string, string>();

  for (const doc of snapshot.docs) {
    const name = String(doc.data().name_short ?? "").trim();
    const key = name.toLowerCase();

    if (name && !mapping.has(key)) {
      mapping.set(key, doc.id);
    }
  }

  return mapping;
}

// ソフトウェア名をFirestoreのドキュメントIDに変換
function resolveSoftwareId(
  sourceName: unknown,
  mapping: Map<string, string>,
  companyId: number,
  fieldName: string
): string | null {
  if (sourceName == null || sourceName === "") {
    return null;
  }

  const name = String(sourceName).trim();

  if (!name) {
    return null;
  }

  const id = mapping.get(name.toLowerCase());

  if (!id) {
    throw new Error(
      `会社ID ${companyId}: ${fieldName}「${name}」に対応するソフトウェアマスターが見つかりません。`
    );
  }

  return id;
}

// companiesのソフトウェアIDを事前確認
function validateCompanySoftware(
  companies: ConvertedCompany[],
  softwareIds: Map<string, string>
): void {
  for (const company of companies) {
    resolveSoftwareId(
      company.data.software_id,
      softwareIds,
      company.mergedId,
      "software_id"
    );

    resolveSoftwareId(
      company.data.b_software_id,
      softwareIds,
      company.mergedId,
      "b_software_id"
    );
  }
}

// コレクションの既存データを全件削除
async function deleteCollection(
  collectionName: string
): Promise<number> {
  const collection = db.collection(collectionName);
  let deleted = 0;

  while (true) {
    const snapshot = await collection
      .limit(BATCH_LIMIT)
      .get();

    if (snapshot.empty) {
      break;
    }

    const batch = db.batch();

    for (const doc of snapshot.docs) {
      batch.delete(doc.ref);
    }

    await batch.commit();

    deleted += snapshot.size;

    console.log(
      `${collectionName}: 削除 ${deleted} 件`
    );
  }

  return deleted;
}

// companiesを新規登録
async function writeCompanies(
  companies: ConvertedCompany[],
  softwareIds: Map<string, string>
): Promise<CompanyIdMap> {
  const collection = db.collection("companies");
  const companyIds: CompanyIdMap = new Map();

  for (
    let start = 0;
    start < companies.length;
    start += BATCH_LIMIT
  ) {
    const batch = db.batch();
    const part = companies.slice(
      start,
      start + BATCH_LIMIT
    );

    for (const company of part) {
      const ref = collection.doc();

      const companyData = {
        ...company.data,
        software_id: resolveSoftwareId(
          company.data.software_id,
          softwareIds,
          company.mergedId,
          "software_id"
        ),
        b_software_id: resolveSoftwareId(
          company.data.b_software_id,
          softwareIds,
          company.mergedId,
          "b_software_id"
        ),
      };

      batch.create(ref, {
        ...(clean(companyData) as Record<string, unknown>),
        party_id: company.mergedId,
        updated_at: FieldValue.serverTimestamp(),
      });

      companyIds.set(company.mergedId, ref.id);
    }

    await batch.commit();

    console.log(
      `companies: ${Math.min(
        start + part.length,
        companies.length
      )} / ${companies.length} 件`
    );
  }

  return companyIds;
}

async function writeDocuments(
  collectionName: string,
  writes: Array<{
    id: string;
    data: Record<string, unknown>;
  }>
): Promise<number> {
  const collection = db.collection(collectionName);
  let created = 0;

  for (
    let start = 0;
    start < writes.length;
    start += BATCH_LIMIT
  ) {
    const part = writes.slice(
      start,
      start + BATCH_LIMIT
    );

    const batch = db.batch();

    for (const item of part) {
      batch.create(
        collection.doc(item.id),
        item.data
      );
    }

    await batch.commit();

    created += part.length;

    console.log(
      `${collectionName}: ${created} / ${writes.length} 件`
    );
  }

  return created;
}

async function writeLegacyData(
  rows: ConvertedLegacyData[],
  companyIds: CompanyIdMap
): Promise<number> {
  const writes: Array<{
    id: string;
    data: Record<string, unknown>;
  }> = [];

  for (const row of rows) {
    const companyId = companyIds.get(row.mergedCompanyId);

    if (!companyId) {
      throw new Error(
        `company_legacy_data: 名寄せID ${row.mergedCompanyId} の会社がありません。`
      );
    }

    const data = clean({
      ...row.data,
      remote: row.pendingSourceData.remote,
      calendar_area: row.pendingSourceData.calendar_area,
    }) as Record<string, unknown>;

    const id = makeId(
      `${companyId}:${JSON.stringify(data)}`
    );

    writes.push({
      id,
      data: {
        company_id: companyId,
        ...data,
      },
    });
  }

  return writeDocuments("company_legacy_data", writes);
}

async function writeContacts(
  rows: ConvertedContact[],
  companyIds: CompanyIdMap
): Promise<number> {
  const writes: Array<{
    id: string;
    data: Record<string, unknown>;
  }> = [];

  for (const row of rows) {
    const companyId = companyIds.get(row.mergedCompanyId);

    if (!companyId) {
      throw new Error(
        `company_contacts: 名寄せID ${row.mergedCompanyId} の会社がありません。`
      );
    }

    const data = {
      company_id: companyId,
      name: row.name,
      role: row.role,
      mobile: row.mobile,
    };

    writes.push({
      id: makeId(
        `${companyId}:${JSON.stringify(data)}`
      ),
      data,
    });
  }

  return writeDocuments("company_contacts", writes);
}

async function writeDeliveries(
  rows: ConvertedDelivery[],
  companyIds: CompanyIdMap
): Promise<number> {
  const writes: Array<{
    id: string;
    data: Record<string, unknown>;
  }> = [];

  for (const row of rows) {
    const companyId = companyIds.get(row.mergedCompanyId);

    if (!companyId) {
      throw new Error(
        `company_deliveries: 名寄せID ${row.mergedCompanyId} の会社がありません。`
      );
    }

    const categoryId = DELIVERY_CATEGORY_IDS[row.category];

    if (!categoryId) {
      throw new Error(
        `company_deliveries: 未対応の納品カテゴリ ${row.category} です。`
      );
    }

    const idData = {
      company_id: companyId,
      category_id: categoryId,
      delivery_date: row.deliveryDate,
      start_date: row.startDate,
      years: row.years,
      end_date: row.endDate,
      has_maintenance: row.hasMaintenance,
      amount: row.amount,
    };

    writes.push({
      id: makeId(
        `${companyId}:${JSON.stringify(clean(idData))}`
      ),
      data: {
        ...idData,
        created_at: FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp(),
      },
    });
  }

  return writeDocuments("company_deliveries", writes);
}

async function writeVisits(
  rows: ConvertedVisit[],
  companyIds: CompanyIdMap
): Promise<number> {
  const writes: Array<{
    id: string;
    data: Record<string, unknown>;
  }> = [];

  const duplicateCounts = new Map<string, number>();

  for (const row of rows) {
    const companyId = companyIds.get(row.mergedCompanyId);

    if (!companyId) {
      throw new Error(
        `visit_history: 名寄せID ${row.mergedCompanyId} の会社がありません。`
      );
    }

    const data = {
      company_id: companyId,
      history_type: row.historyType,
      date: row.date,
      title: row.title,
      category: row.category,
      content: row.content,
      user_id: row.userId,
      user_name: row.userName,
      created_at: row.createdAt,
      updated_at: null,
      updated_by: null,
      deleted_at: null,
      deleted_by: null,
    };

    const baseKey =
      `${companyId}:${JSON.stringify(clean(data))}`;

    const occurrence = duplicateCounts.get(baseKey) ?? 0;

    duplicateCounts.set(baseKey, occurrence + 1);

    writes.push({
      id: makeId(`${baseKey}:${occurrence}`),
      data: clean(data) as Record<string, unknown>,
    });
  }

  return writeDocuments("visit_history", writes);
}

export async function writeMigrationData(
  data: MigrationData
): Promise<void> {
  console.log("\n===== ソフトウェアマスター確認 =====");

  const softwareIds = await loadSoftwareIdMap();

  validateCompanySoftware(
    data.companies,
    softwareIds
  );

  console.log("ソフトウェアマスターの照合が完了しました。");

  console.log("\n===== 既存移行データ削除 =====");

  for (const collectionName of MIGRATION_COLLECTIONS) {
    console.log(`\n${collectionName} 削除開始`);

    const deleted = await deleteCollection(collectionName);

    console.log(`削除件数: ${deleted}`);
  }

  console.log("\n===== companies 新規登録 =====");

  const companyIds = await writeCompanies(
    data.companies,
    softwareIds
  );

  console.log(`会社ID対応件数: ${companyIds.size}`);

  console.log("\n===== company_legacy_data 新規登録 =====");

  const legacyCount = await writeLegacyData(
    data.legacyData,
    companyIds
  );

  console.log(`新規登録件数: ${legacyCount}`);

  console.log("\n===== company_contacts 新規登録 =====");

  const contactCount = await writeContacts(
    data.contacts,
    companyIds
  );

  console.log(`新規登録件数: ${contactCount}`);

  console.log("\n===== company_deliveries 新規登録 =====");

  const deliveryCount = await writeDeliveries(
    data.deliveries,
    companyIds
  );

  console.log(`新規登録件数: ${deliveryCount}`);

  console.log("\n===== visit_history 新規登録 =====");

  const visitCount = await writeVisits(
    data.visits,
    companyIds
  );

  console.log(`新規登録件数: ${visitCount}`);

  console.log("\n===== 移行結果 =====");

  console.table({
    companies: companyIds.size,
    company_legacy_data: legacyCount,
    company_contacts: contactCount,
    company_deliveries: deliveryCount,
    visit_history: visitCount,
  });
}
