import { auth } from "../firebase";

const API_BASE_URL = "/admin-api";

async function request<T>(
  path: string,
  method: string = "GET",
  body?: unknown
): Promise<T> {
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error("ログインしていません。");
  }

  const idToken = await currentUser.getIdToken();

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${idToken}`,
      "Content-Type": "application/json",
    },
    ...(body !== undefined
      ? { body: JSON.stringify(body) }
      : {}),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.error ??
        `API通信に失敗しました。（${response.status}）`
    );
  }

  return result as T;
}

// ==================================================
// 社員管理API
// ==================================================

export function getEmployees<T>() {
  return request<T>("/employees");
}

export function getEmployee<T>(userId: string) {
  return request<T>(
    `/employees/${encodeURIComponent(userId)}`
  );
}

export function createEmployee<T>(data: unknown) {
  return request<T>("/employees", "POST", data);
}

export function updateEmployee<T>(
  userId: string,
  data: unknown
) {
  return request<T>(
    `/employees/${encodeURIComponent(userId)}`,
    "PUT",
    data
  );
}

export function deleteEmployee<T>(userId: string) {
  return request<T>(
    `/employees/${encodeURIComponent(userId)}`,
    "DELETE"
  );
}

// 初回パスワード設定案内メール送信
export function sendInitialPasswordEmail<T>(
  userId: string
) {
  return request<T>(
    `/employees/${encodeURIComponent(userId)}/send-initial-email`,
    "POST"
  );
}

// ==================================================
// ソフトウェア管理API
// ==================================================

export function getSoftware<T>() {
  return request<T>("/software");
}

export function createSoftware<T>(data: unknown) {
  return request<T>(
    "/software",
    "POST",
    data
  );
}

export function updateSoftware<T>(
  id: string,
  data: unknown
) {
  return request<T>(
    `/software/${encodeURIComponent(id)}`,
    "PUT",
    data
  );
}

export function deleteSoftware<T>(id: string) {
  return request<T>(
    `/software/${encodeURIComponent(id)}`,
    "DELETE"
  );
}

export function reorderSoftware<T>(ids: string[]) {
  return request<T>(
    "/software/reorder",
    "PUT",
    { ids }
  );
}

// ==================================================
// 営業エリア管理API
// ==================================================

// 営業エリア管理データ取得
export function getSalesAreas<T>() {
  return request<T>("/sales-areas");
}

// 営業エリアの新規登録
export function createSalesArea<T>(
  data: {
    prefecture_code: string;
    name: string;
  }
) {
  return request<T>(
    "/sales-areas/areas",
    "POST",
    data
  );
}

// 営業エリアの更新
export function updateSalesArea<T>(
  id: string,
  data: {
    name: string;
    memo?: string | null;
  }
) {
  return request<T>(
    `/sales-areas/areas/${encodeURIComponent(id)}`,
    "PUT",
    data
  );
}

// 営業エリアの有効・無効切り替え
export function toggleSalesArea<T>(
  id: string,
  enabled: boolean
) {
  return request<T>(
    `/sales-areas/areas/${encodeURIComponent(id)}/enabled`,
    "PATCH",
    { enabled }
  );
}

// 営業エリアの並び順更新
export function reorderSalesAreas<T>(
  ids: string[]
) {
  return request<T>(
    "/sales-areas/areas/reorder",
    "PATCH",
    { ids }
  );
}

// 営業エリアの担当者設定・解除
export function updateSalesAreaUser<T>(
  id: string,
  userId: string | null
) {
  return request<T>(
    `/sales-areas/areas/${encodeURIComponent(id)}/user`,
    "PATCH",
    {
      user_id: userId || null,
    }
  );
}

// 市区町村・独自地区の一括振分・解除
// cityIdsには選択中のエリアに所属させる全IDを指定
export function updateSalesAreaCities<T>(
  id: string,
  cityIds: string[]
) {
  return request<T>(
    `/sales-areas/areas/${encodeURIComponent(id)}/cities`,
    "PATCH",
    {
      city_ids: cityIds,
    }
  );
}

// 営業エリアの削除
export function deleteSalesArea<T>(
  id: string
) {
  return request<T>(
    `/sales-areas/areas/${encodeURIComponent(id)}`,
    "DELETE"
  );
}

// 市区町村の営業地区割り当て・解除
// 旧画面とのビルド互換用
// 新画面ではupdateSalesAreaCitiesを使用
export function updateCityArea<T>(
  id: string,
  salesAreaId: string | null
) {
  return request<T>(
    `/sales-areas/cities/${encodeURIComponent(id)}/area`,
    "PATCH",
    {
      sales_area_id: salesAreaId || null,
    }
  );
}

// 市区町村の有効・無効切り替え
export function toggleCityEnabled<T>(
  id: string,
  enabled: boolean
) {
  return request<T>(
    `/sales-areas/cities/${encodeURIComponent(id)}/enabled`,
    "PATCH",
    { enabled }
  );
}

// 市区町村の担当者割り当て・解除
// 旧画面とのビルド互換用
// 新画面ではupdateSalesAreaUserを使用
export function updateCityUser<T>(
  id: string,
  userId: string | null
) {
  return request<T>(
    `/sales-areas/cities/${encodeURIComponent(id)}/user`,
    "PATCH",
    {
      user_id: userId || null,
    }
  );
}

// 独自地区の新規登録
export function createChildCity<T>(
  parentId: string,
  name: string
) {
  return request<T>(
    `/sales-areas/cities/${encodeURIComponent(parentId)}/children`,
    "POST",
    { name }
  );
}

// 市区町村の使用件数取得
export function getCityUsage<T>(id: string) {
  return request<T>(
    `/sales-areas/cities/${encodeURIComponent(id)}/usage`
  );
}

// 独自地区の削除
export function deleteChildCity<T>(id: string) {
  return request<T>(
    `/sales-areas/cities/${encodeURIComponent(id)}`,
    "DELETE"
  );
}

// 都道府県の表示・並び順設定
export function updatePrefectureSettings<T>(
  settings: {
    code: string;
    visible: boolean;
    sort_order: number;
  }[]
) {
  return request<T>(
    "/sales-areas/prefectures/settings",
    "PATCH",
    { settings }
  );
}

// ==================================================
// 販売店・営業所管理API
// ==================================================

// 販売店・営業所一覧取得
export function getDealerMaster<T>() {
  return request<T>("/dealer-master");
}

// 販売店・営業所の新規登録
export function createDealer<T>(data: {
  name: string;
  is_internal: boolean;
}) {
  return request<T>("/dealer-master", "POST", data);
}

// 販売店・営業所の更新
export function updateDealer<T>(
  id: string,
  data: {
    name: string;
    is_internal: boolean;
  }
) {
  return request<T>(
    `/dealer-master/${encodeURIComponent(id)}`,
    "PUT",
    data
  );
}

// 表示順の保存
export function reorderDealers<T>(ids: string[]) {
  return request<T>(
    "/dealer-master/reorder",
    "PUT",
    { ids }
  );
}

// 販売店・営業所の一括保存
export function saveDealerMaster<T>(
  items: {
    id: string | null;
    name: string;
    is_internal: boolean;
  }[]
) {
  return request<T>(
    "/dealer-master/bulk",
    "PUT",
    { items }
  );
}

// ==================================================
// 会社管理API
// ==================================================

// 会社一覧取得
export function getCompanies<T>() {
  return request<T>("/companies");
}

// 会社検索用マスターのみ取得
export function getCompanySearchMasters<T>() {
  return request<T>("/companies/search-masters");
}

// 会社詳細取得
export function getCompany<T>(companyId: string) {
  return request<T>(
    `/companies/${encodeURIComponent(companyId)}`
  );
}

// 会社基本情報更新
export function updateCompany<T>(
  companyId: string,
  data: {
    name?: string;
    kana?: string | null;
    rep_position?: string | null;
    rep_name?: string | null;
    rep_mobile?: string | null;

    shitei_koujou?: string | null;
    ninshou_koujou?: string | null;
    group_name?: string | null;
    shinkoukai?: string | null;
    rank?: string | null;

    software_id?: string | number | null;
    b_software_id?: string | number | null;
    software_start_date?: string | null;
    software_years?: string | number | null;
    software_end_date?: string | null;

    // 所在地情報
    postal_code?: string | null;
    pref_code?: string | null;
    sales_area_id?: string | number | null;
    city_id?: string | number | null;
    user_id?: string | number | null;
    denwachou?: string | null;
    address1?: string | null;
    address2?: string | null;
    tel?: string | null;
    fax?: string | null;
    url?: string | null;

    // メモ・特記事項
    sales_note?: string | null;
  }
): Promise<T> {
  return request<T>(
    `/companies/${encodeURIComponent(companyId)}`,
    "PATCH",
    data
  );
}

// 会社の論理削除
export function deleteCompany<T>(
  companyId: string
): Promise<T> {
  return request<T>(
    `/companies/${encodeURIComponent(companyId)}`,
    "DELETE"
  );
}

// ==================================================
// 訪問履歴API
// ==================================================

// 訪問履歴の登録・更新データ
export interface VisitHistoryInput {
  date: string;
  title: string;
  category: string;
  user_id: string | number;
  content: string;
}

// 訪問履歴データ
export interface VisitHistoryRecord {
  id: string | number;
  company_id?: string | number | null;
  history_type?: string | null;
  date?: unknown;
  title?: string | null;
  category?: string | null;
  content?: string | null;
  user_id?: string | number | null;
  user_name?: string | null;
  created_at?: unknown;
  updated_at?: unknown;
  updated_by?: string | number | null;
  deleted_at?: unknown;
  deleted_by?: string | number | null;
}

// 訪問履歴の担当者
export interface VisitHistoryStaff {
  id: string | number;
  code?: string | number | null;
  name: string;
  name_short?: string | null;
  enabled?: boolean;
  is_employee?: boolean;
}

// カテゴリー・担当者・ログインユーザー
export interface VisitHistoryOptions {
  categories: string[];
  staff: VisitHistoryStaff[];
  currentUserId: string;
}

// 訪問履歴一覧取得結果
export interface VisitHistoryResponse {
  visits: VisitHistoryRecord[];
}

// 訪問履歴登録・更新結果
export interface VisitHistorySaveResponse {
  success: boolean;
  visit: VisitHistoryRecord;
}

// 訪問履歴削除結果
export interface VisitHistoryDeleteResponse {
  success: boolean;
  visitId: string;
}

// カテゴリー・担当者一覧取得
export function getVisitHistoryOptions<
  T = VisitHistoryOptions
>(): Promise<T> {
  return request<T>(
    "/visit-history/options"
  );
}

// 会社別訪問履歴一覧取得
export function getVisitHistory<
  T = VisitHistoryResponse
>(
  companyId: string
): Promise<T> {
  return request<T>(
    `/visit-history/${encodeURIComponent(companyId)}`
  );
}

// 訪問履歴の新規登録
export function createVisitHistory<
  T = VisitHistorySaveResponse
>(
  companyId: string,
  data: VisitHistoryInput
): Promise<T> {
  return request<T>(
    `/visit-history/${encodeURIComponent(companyId)}`,
    "POST",
    data
  );
}

// 訪問履歴の更新
export function updateVisitHistory<
  T = VisitHistorySaveResponse
>(
  companyId: string,
  visitId: string,
  data: VisitHistoryInput
): Promise<T> {
  return request<T>(
    `/visit-history/${encodeURIComponent(companyId)}/${encodeURIComponent(visitId)}`,
    "PATCH",
    data
  );
}

// 訪問履歴の論理削除
export function deleteVisitHistory<
  T = VisitHistoryDeleteResponse
>(
  companyId: string,
  visitId: string
): Promise<T> {
  return request<T>(
    `/visit-history/${encodeURIComponent(companyId)}/${encodeURIComponent(visitId)}`,
    "DELETE"
  );
}

// ==================================================
// ダッシュボードAPI
// ==================================================

// ユーザー別ウィジェット設定取得
export function getDashboardSettings<T>() {
  return request<T>("/dashboard/settings");
}

// ユーザー別ウィジェット設定保存
export function saveDashboardSettings<T>(
  device: "pc" | "mobile",
  widgets: unknown[]
) {
  return request<T>(
    "/dashboard/settings",
    "PUT",
    { device, widgets }
  );
}

// 営業所別・営業全体の連絡事項取得
export function getOfficeNotices<T>() {
  return request<T>("/dashboard/notices");
}

// 連絡事項更新
export function updateOfficeNotice<T>(
  id: string,
  text: string
) {
  return request<T>(
    `/dashboard/notices/${encodeURIComponent(id)}`,
    "PUT",
    { text }
  );
}

// ==================================================
// 納品区分マスターAPI
// ==================================================

// 納品区分マスター一覧取得
export function getDeliveryCategories<T>() {
  return request<T>("/delivery-categories");
}

// 納品区分マスター新規登録
export function createDeliveryCategory<T>(data: unknown) {
  return request<T>("/delivery-categories", "POST", data);
}

// 納品区分マスター更新
export function updateDeliveryCategory<T>(
  id: string,
  data: unknown,
) {
  return request<T>(
    `/delivery-categories/${encodeURIComponent(id)}`,
    "PUT",
    data
  );
}

// 納品区分マスター表示順保存
export function reorderDeliveryCategories<T>(ids: string[]) {
  return request<T>(
    "/delivery-categories/reorder",
    "PUT",
    { ids }
  );
}

// ==================================================
// 会社検索設定API
// ==================================================

// ユーザー別会社検索設定取得
export function getCompanySearchSettings<T>() {
  return request<T>("/companies/search-settings");
}

// ユーザー別会社検索設定保存
export function saveCompanySearchSettings<T>(
  settings: {
    keyword: string;

    search_mode:
      | "name"
      | "phone"
      | "representative"
      | "note";

    pref_code: string;
    sales_area_name: string;
    chiku_name: string;
    address: string;
    rank: string;
    software_id: string;
    b_software_id: string;
    contract_end_month: string;

    // 除外検索条件
    exclude_rank_x: boolean;
    exclude_software_mark: boolean;
    exclude_external: boolean;
    exclude_closed: boolean;
    exclude_elderly: boolean;

    pinned: boolean;
  }
) {
  return request<T>(
    "/companies/search-settings",
    "PUT",
    { settings }
  );
}

// ==================================================
// 会社一覧表示設定API
// ==================================================

// 一覧表示設定の型定義
export interface CompanyLayoutSettings {
  columns: {
    key: string;
    label: string;
    visible: boolean;
    width?: number;
  }[];

  page_size: number;

  sort_key: string;

  sort_direction: "asc" | "desc";
}

// ユーザー別会社一覧表示設定取得
export function getCompanyLayoutSettings<T>() {
  return request<T>(
    "/companies/layout-settings"
  );
}

// ユーザー別会社一覧表示設定保存
export function saveCompanyLayoutSettings<T>(
  settings: CompanyLayoutSettings
) {
  return request<T>(
    "/companies/layout-settings",
    "PUT",
    { settings }
  );
}

// ==================================================
// 最適ルート検索API
// ==================================================

// 現在地
export interface RouteOrigin {
  latitude: number;
  longitude: number;
}

// 訪問先会社
export interface RouteCompany {
  order: number;
  id: string;
  name: string;
  address: string;
}

// 最適ルート検索結果
export interface RouteSearchResult {
  origin: RouteOrigin;
  companies: RouteCompany[];
  distanceMeters: number;
  durationSeconds: number;
}

// 最適ルート検索
export function optimizeRoute(
  origin: RouteOrigin,
  companyIds: string[]
): Promise<RouteSearchResult> {
  return request<RouteSearchResult>(
    "/routes/optimize",
    "POST",
    {
      origin,
      companyIds,
    }
  );
}

// ==================================================
// 顧客情報更新API
// ==================================================

export interface CustomerRecordUpdate {
  id: string;
  fields: Record<string, string | boolean | null>;
}

export interface CustomerInfoUpdate {
  contacts?: CustomerRecordUpdate[];
  deliveries?: CustomerRecordUpdate[];
  legacyRecords?: CustomerRecordUpdate[];

  // 顧客側の備考
  customer_note?: string | null;
}

export interface CustomerInfoUpdateResponse {
  success: boolean;
  updated: number;

  // 新規納品明細の仮IDと登録後ID
  createdIds?: Record<string, string>;
}

export function updateCustomerInfo<
  T = CustomerInfoUpdateResponse
>(
  companyId: string,
  data: CustomerInfoUpdate
): Promise<T> {
  return request<T>(
    `/companies/${encodeURIComponent(companyId)}/customer-info`,
    "PATCH",
    data
  );
}

// ==================================================
// 履歴・対応一覧API
// ==================================================

export interface VisitHistoryListRecord {
  id: string | number;
  company_id: string | number;
  company_name: string;
  date: string | null;
  title: string | null;
  content: string | null;
  category: string | null;
  history_type: string | null;
  user_id: string | number | null;
  user_name: string | null;
  branch: string | null;
}

export interface VisitHistoryListStaff {
  id: string | number;
  code?: string | number | null;
  name: string;
  name_short?: string | null;
  branch?: string | null;
}

export interface VisitHistoryListResponse {
  visits: VisitHistoryListRecord[];
  staff: VisitHistoryListStaff[];
  currentUserId: string;
}

export function getVisitHistoryList(
  start: string,
  end: string
): Promise<VisitHistoryListResponse> {
  const params = new URLSearchParams({
    start,
    end,
  });

  return request<VisitHistoryListResponse>(
    `/visit-history/list?${params.toString()}`
  );
}
