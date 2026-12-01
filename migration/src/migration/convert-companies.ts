
import type { SelectedCompanySource } from "./select-company-source.js";
import { convertDate } from "./convert-date.js";
import { db } from "../firebase.js";

export interface ConvertedCompany {
  mergedId: number;
  source: "KOKYAKU" | "EIGYOU";
  data: Record<string, unknown>;
  addressSource: {
    prefectureName: string;
    address1: string;
    address2: string;
  };
}

export interface CompanyConversionResult {
  companies: ConvertedCompany[];
  errors: string[];
}

function getText(row: Record<string, unknown>, column: string): string {
  const value = row[column];
  return value == null ? "" : String(value).trim();
}

// 住所は旧DBの原文を保持する
function getRawText(
  row: Record<string, unknown>,
  column: string
): string {
  const value = row[column];
  return value == null ? "" : String(value);
}

function getNumber(row: Record<string, unknown>, column: string): number | null {
  const value = row[column];
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function getDate(value: unknown): ReturnType<typeof convertDate> {
  if (value instanceof Date || typeof value === "string") {
    return convertDate(value);
  }
  return null;
}

function normalizeSoftwareName(name: string): string {
  return name.trim() === "BL(W)" ? "ＢＬ" : name.trim();
}

export async function convertCompanies(
  selected: SelectedCompanySource[]
): Promise<CompanyConversionResult> {
  const companies: ConvertedCompany[] = [];
  const errors: string[] = [];

  // ソフトウェアマスターをコード順に読み込む
  const softwareSnapshot = await db
    .collection("software")
    .orderBy("code", "asc")
    .get();

  const softwareIds = new Map<string, string>();

  for (const doc of softwareSnapshot.docs) {
    const nameShort = doc.get("name_short");

    if (
      typeof nameShort === "string" &&
      nameShort.trim() &&
      !softwareIds.has(nameShort.trim())
    ) {
      softwareIds.set(nameShort.trim(), doc.id);
    }
  }

  function resolveSoftwareId(
    name: string,
    field: string,
    mergedId: number
  ): string | null {
    if (!name) return null;

    const normalizedName = normalizeSoftwareName(name);
    const id = softwareIds.get(normalizedName);

    if (!id) {
      errors.push(
        `名寄せ後会社ID ${mergedId} の ${field}「${name}」に対応するソフトウェアマスターがありません。`
      );
      return null;
    }

    return id;
  }

  // 営業DBのソフト・契約情報
  function getSalesSoftwareFields(
    salesRow: Record<string, unknown> | null,
    mergedId: number
  ): Record<string, unknown> {
    if (!salesRow) {
      return {
        software_id: null,
        b_software_id: null,
        software_start_date: null,
        software_years: null,
        software_end_date: null,
      };
    }

    const soft = getText(salesRow, "Soft");
    const bSoft = getText(salesRow, "B_Soft");

    return {
      software_id: resolveSoftwareId(soft, "Soft", mergedId),
      b_software_id: resolveSoftwareId(bSoft, "B_Soft", mergedId),
      software_start_date: getDate(salesRow["Keiyaku_Date"]),
      software_years: getNumber(salesRow, "Keiyaku_Nen"),
      software_end_date: getDate(salesRow["Keiyaku_End"]),
    };
  }

  for (const item of selected) {
    const customerRow = item.customerRow as Record<string, unknown> | null;
    const salesRow = item.salesRow as Record<string, unknown> | null;

    const salesSoftwareFields = getSalesSoftwareFields(
      salesRow,
      item.mergedId
    );

    // 営業DB側の情報は採用元に関係なく移行する
    const salesFields: Record<string, unknown> = {
      ninshou_koujou: salesRow ? getText(salesRow, "Ninshou") : "",
      group_name: salesRow ? getText(salesRow, "Shatai") : "",
      shitei_koujou: salesRow ? getText(salesRow, "Shitei") : "",
      shinkoukai: salesRow ? getText(salesRow, "Shinkoukai") : "",
      denwachou: salesRow ? getText(salesRow, "Denwachou") : "",
      rank: salesRow ? getText(salesRow, "Rank") : "",
      sales_note: salesRow ? getText(salesRow, "Comment") : "",
    };

    if (item.source === "KOKYAKU") {
      if (!customerRow) {
        errors.push(
          `名寄せ後会社ID ${item.mergedId}: 顧客DBのデータがありません。`
        );
        continue;
      }

      const name = getText(customerRow, "Name")
        .replace(/^※+/, "")
        .trim();

      const dealerName = getText(customerRow, "Hanbaiten");
      const address1 = getRawText(customerRow, "Jusho1");
      const address2 = getRawText(customerRow, "Jusho2");

      const data: Record<string, unknown> = {
        party_id: item.mergedId,
        name,
        kana: getText(customerRow, "Kana"),
        postal_code: getText(customerRow, "Yubin"),
        address1,
        address2,
        tel: getText(customerRow, "Tel"),
        fax: getText(customerRow, "Fax"),
        rep_name: getText(customerRow, "Daihyou"),
        customer_note: getText(customerRow, "Bikou"),
        url: getText(customerRow, "URL") || null,
        calendar_quantity: getNumber(customerRow, "calendar_suryo"),
        created_at: getDate(customerRow["touroku_date"]),
        delivery_date: getDate(customerRow["Kounyu_YMD"]),
        dealer: dealerName || null,

        ...salesFields,
        ...salesSoftwareFields,
      };

      companies.push({
        mergedId: item.mergedId,
        source: item.source,
        data,
        addressSource: {
          prefectureName: "",
          address1,
          address2,
        },
      });

      continue;
    }

    if (!salesRow) {
      errors.push(
        `名寄せ後会社ID ${item.mergedId}: 営業DBのデータがありません。`
      );
      continue;
    }

    const address1 = getRawText(salesRow, "Address1");
    const address2 = getRawText(salesRow, "Address2");

    companies.push({
      mergedId: item.mergedId,
      source: item.source,
      data: {
        party_id: item.mergedId,
        name: getText(salesRow, "Kokyaku_Name"),
        rep_name: getText(salesRow, "Daihyou"),
        postal_code: getText(salesRow, "Yuubin"),
        address1,
        address2,
        tel: getText(salesRow, "Tel"),
        fax: getText(salesRow, "Fax"),

        ...salesFields,
        ...salesSoftwareFields,
      },
      addressSource: {
        prefectureName: getText(salesRow, "Ken"),
        address1,
        address2,
      },
    });
  }

  return { companies, errors };
}
