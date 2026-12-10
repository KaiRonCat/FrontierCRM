// ========================================
// 所在地情報の共通型定義
// ========================================

export interface CompanyLocationFields {
  postal_code: string;
  pref_code: string;
  sales_area_id: string;
  city_id: string;
  user_id: string;
  denwachou: string;
  address1: string;
  address2: string;
  tel: string;
  fax: string;
  url: string;
}

export type CompanyLocationField =
  keyof CompanyLocationFields;

// 都道府県マスター
export interface LocationPrefecture {
  code: string;
  name: string;
  visible?: boolean;
  sort_order?: number;
}

// 営業エリアマスター
export interface LocationSalesArea {
  id: string | number;
  prefecture_code: string;
  name: string;
  enabled: boolean;
  user_id: string | number | null;
  sort_order?: number;
}

// 市区町村マスター
export interface LocationCity {
  id: string | number;
  prefecture_code: string;
  base_city_code: string | number | null;
  city_code: string;
  name: string;
  sales_area_id: string | number | null;
  enabled: boolean;
}

// 担当者マスター
export interface LocationStaff {
  id: string | number;
  code: string | number | null;
  name: string;
  name_short?: string | null;
  branch: string | null;
  enabled: boolean;
  is_employee: boolean;
}

// 所在地マスター
export interface CompanyLocationMasters {
  prefectures: LocationPrefecture[];
  areas: LocationSalesArea[];
  cities: LocationCity[];
  staff: LocationStaff[];
}

// 編集対象項目
export const companyLocationFields:
  CompanyLocationField[] = [
    "postal_code",
    "pref_code",
    "sales_area_id",
    "city_id",
    "user_id",
    "denwachou",
    "address1",
    "address2",
    "tel",
    "fax",
    "url",
  ];

// 空のマスター
export function emptyLocationMasters():
  CompanyLocationMasters {
  return {
    prefectures: [],
    areas: [],
    cities: [],
    staff: [],
  };
}

// DBの値を文字列へ変換
function toText(
  value: unknown
): string {
  if (
    value === null ||
    value === undefined
  ) {
    return "";
  }

  return String(value);
}

// 会社データから所在地情報を取得
export function readLocationFields(
  company: Record<string, unknown>
): CompanyLocationFields {
  return {
    postal_code:
      toText(company.postal_code),

    pref_code:
      toText(company.pref_code).trim(),

    sales_area_id:
      toText(company.sales_area_id),

    city_id:
      toText(company.city_id),

    user_id:
      toText(company.user_id),

    denwachou:
      toText(company.denwachou),

    address1:
      toText(company.address1),

    address2:
      toText(company.address2),

    tel:
      toText(company.tel),

    fax:
      toText(company.fax),

    url:
      toText(company.url),
  };
}
