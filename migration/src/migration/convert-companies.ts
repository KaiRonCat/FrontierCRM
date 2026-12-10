import type { SelectedCompanySource } from "./select-company-source.js";
import { convertDate } from "./convert-date.js";
import { prefectures } from "../../../frontend-common/src/data/prefectures.js";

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

// 住所や移行元の文字列をそのまま保持する
function getRawText(
  row: Record<string, unknown>,
  column: string
): string {
  const value = row[column];
  return value == null ? "" : String(value);
}

function getNumber(
  row: Record<string, unknown>,
  column: string
): number | null {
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

// 都道府県名から2桁コードを取得
function resolvePrefectureCode(
  prefectureName: string,
  mergedId: number,
  errors: string[]
): string | null {
  const name = prefectureName.trim();

  if (!name) return null;

  const prefecture = prefectures.find(
    (item) => item.name === name
  );

  if (!prefecture) {
    errors.push(
      `名寄せ後会社ID ${mergedId}: 都道府県「${name}」に対応するマスターが見つかりません。`
    );
    return null;
  }

  return prefecture.code;
}

export async function convertCompanies(
  selected: SelectedCompanySource[]
): Promise<CompanyConversionResult> {
  const companies: ConvertedCompany[] = [];
  const errors: string[] = [];

  // ソフトウェア名は旧DBの値を保持する。
  // マスターIDへの変換は、それぞれの移行先で行う。
  function resolveSoftwareName(
    name: string,
    field: string,
    mergedId: number
  ): string | null {
    if (!name) return null;

    const normalizedName = normalizeSoftwareName(name);

    if (!normalizedName) return null;

    return normalizedName;
  }

  // 営業DBの代表者情報
  // 基本情報の採用元に関係なく営業DBから取得する。
  // 役職と氏名の自動分離は行わない。
  function getSalesRepresentativeFields(
    salesRow: Record<string, unknown> | null
  ): Record<string, unknown> {
    if (!salesRow) {
      return {
        rep_position: null,
        rep_name: "",
        rep_mobile: null,
      };
    }

    return {
      rep_position: null,
      rep_name: getRawText(salesRow, "Daihyou"),
      rep_mobile: getText(salesRow, "Keitai") || null,
    };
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
      software_id: resolveSoftwareName(soft, "Soft", mergedId),
      b_software_id: resolveSoftwareName(bSoft, "B_Soft", mergedId),
      software_start_date: getDate(salesRow["Keiyaku_Date"]),
      software_years: getNumber(salesRow, "Keiyaku_Nen"),
      software_end_date: getDate(salesRow["Keiyaku_End"]),
    };
  }

  // 営業DB側の情報は採用元に関係なく移行する
  function getSalesFields(
    salesRow: Record<string, unknown> | null,
    mergedId: number
  ): Record<string, unknown> {
    if (!salesRow) {
      return {
        ninshou_koujou: "",
        group_name: "",
        shitei_koujou: "",
        shinkoukai: "",
        denwachou: "",
        rank: "",
        sales_note: "",
        pref_code: null,
        chiku_name: "",
        city_id: null,
        sales_area_name: "",
        sales_area_id: null,
      };
    }

    return {
      ninshou_koujou: getText(salesRow, "Ninshou"),
      group_name: getText(salesRow, "Shatai"),
      shitei_koujou: getText(salesRow, "Shitei"),
      shinkoukai: getText(salesRow, "Shinkoukai"),
      denwachou: getText(salesRow, "Denwachou"),
      rank: getText(salesRow, "Rank"),
      sales_note: getText(salesRow, "Comment"),

      // 都道府県名を2桁コードに変換
      pref_code: resolvePrefectureCode(
        getText(salesRow, "Ken"),
        mergedId,
        errors
      ),

      // 旧DBの文字列をそのまま保存
      chiku_name: getRawText(salesRow, "Chiku"),
      city_id: null,

      // 営業エリア名も旧DBの文字列をそのまま保存
      sales_area_name: getRawText(salesRow, "Search_Area"),
      sales_area_id: null,
    };
  }

  for (const item of selected) {
    const customerRow = item.customerRow as Record<string, unknown> | null;
    const salesRow = item.salesRow as Record<string, unknown> | null;

    const salesRepresentativeFields =
      getSalesRepresentativeFields(salesRow);

    const salesSoftwareFields = getSalesSoftwareFields(
      salesRow,
      item.mergedId
    );

    const salesFields = getSalesFields(
      salesRow,
      item.mergedId
    );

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
        customer_note: getText(customerRow, "Bikou"),
        url: getText(customerRow, "URL") || null,
        calendar_quantity: getNumber(customerRow, "calendar_suryo"),
        created_at: getDate(customerRow["touroku_date"]),
        delivery_date: getDate(customerRow["Kounyu_YMD"]),
        dealer: dealerName || null,

        ...salesRepresentativeFields,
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
        postal_code: getText(salesRow, "Yuubin"),
        address1,
        address2,
        tel: getText(salesRow, "Tel"),
        fax: getText(salesRow, "Fax"),

        ...salesRepresentativeFields,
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
