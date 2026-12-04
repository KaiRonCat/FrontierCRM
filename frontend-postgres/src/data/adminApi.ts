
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
      result.error ?? `API request failed: ${response.status}`
    );
  }

  return result as T;
}

// 社員管理
export function getEmployees<T>() {
  return request<T>("/employees");
}

export function getEmployee<T>(userId: string) {
  return request<T>(`/employees/${encodeURIComponent(userId)}`);
}

export function createEmployee<T>(data: unknown) {
  return request<T>("/employees", "POST", data);
}

export function updateEmployee<T>(userId: string, data: unknown) {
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

export function sendInitialPasswordEmail<T>(userId: string) {
  return request<T>(
    `/employees/${encodeURIComponent(userId)}/send-initial-email`,
    "POST"
  );
}

// 会社管理
export function getCompanies<T>() {
  return request<T>("/companies");
}

export function getCompany<T>(companyId: string) {
  return request<T>(
    `/companies/${encodeURIComponent(companyId)}`
  );
}

// 社員別設定
export function getUserSettings<T>() {
  return request<T>("/user-settings");
}

export function saveUserSettings<T>(data: {
  layout_json: unknown;
  last_filters: unknown;
  last_tabs: unknown;
}) {
  return request<T>("/user-settings", "PUT", data);
}

// ログイン・ログアウト履歴
export function recordLoginHistory<T>() {
  return request<T>("/auth/login-history", "POST");
}

export function recordLogoutHistory<T>() {
  return request<T>("/auth/logout-history", "POST");
}

// ログイン中の社員情報
export function getCurrentUser<T>() {
  return request<T>("/auth/me");
}

// 営業地区割データ
export interface SalesAreaData {
  areas: {
    id: number;
    prefecture_code: string;
    name: string;
    memo: string | null;
    enabled: boolean;
    sort_order: number;
  }[];
  prefectures: {
    code: string;
    name: string;
    visible: boolean;
    sort_order: number;
  }[];
  cities: {
    id: number;
    parent_id: number | null;
    prefecture_code: string;
    base_city_code: string;
    name: string;
    sales_area_id: number | null;
    user_id: number | null;
    enabled: boolean;
  }[];
  staff: {
    id: number;
    code: string;
    name: string;
    name_short: string | null;
    enabled: boolean;
    is_employee: boolean;
  }[];
}

// 営業地区割データ取得
export function getSalesAreaData() {
  return request<SalesAreaData>("/sales-areas");
}

// 営業地区登録
export function createSalesArea(data: {
  prefecture_code: string;
  name: string;
}) {
  return request("/sales-areas/areas", "POST", data);
}

// 営業地区更新
export function updateSalesArea(
  id: number,
  data: { name: string; memo: string | null }
) {
  return request(`/sales-areas/areas/${id}`, "PUT", data);
}

// 営業地区の有効・無効
export function setSalesAreaEnabled(id: number, enabled: boolean) {
  return request(`/sales-areas/areas/${id}/enabled`, "PATCH", { enabled });
}

// 営業地区の並び順
export function reorderSalesAreas(ids: number[]) {
  return request("/sales-areas/areas/reorder", "PATCH", { ids });
}

// 市区町村の営業地区割り当て
export function updateCitySalesArea(
  id: number,
  sales_area_id: number | null
) {
  return request(`/sales-areas/cities/${id}/area`, "PATCH", {
    sales_area_id,
  });
}

// 市区町村の有効・無効
export function setCityEnabled(id: number, enabled: boolean) {
  return request(`/sales-areas/cities/${id}/enabled`, "PATCH", { enabled });
}

// 市区町村の担当者割り当て
export function assignCityUser(id: number, user_id: number | null) {
  return request(`/sales-areas/cities/${id}/user`, "PATCH", { user_id });
}

// 子地区登録
export function createChildCity(
  parentId: number,
  name: string
) {
  return request(
    `/sales-areas/cities/${parentId}/children`,
    "POST",
    { name }
  );
}

// 市区町村の会社使用件数取得
export function getCityUsage(id: number) {
  return request<{ usage_count: number }>(
    `/sales-areas/cities/${id}/usage`
  );
}

// 子地区削除
export function deleteCity(id: number) {
  return request<{ success: boolean }>(
    `/sales-areas/cities/${id}`,
    "DELETE"
  );
}

// 都道府県の表示・並び順設定
export function updatePrefectureSettings(
  settings: {
    code: string;
    visible: boolean;
    sort_order: number;
  }[]
) {
  return request("/sales-areas/prefectures/settings", "PATCH", { settings });
}
