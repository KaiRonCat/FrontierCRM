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

// 営業地区の新規登録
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

// 営業地区の更新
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

// 営業地区の有効・無効切り替え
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

// 営業地区の並び順更新
export function reorderSalesAreas<T>(
  ids: string[]
) {
  return request<T>(
    "/sales-areas/areas/reorder",
    "PATCH",
    { ids }
  );
}

// 市区町村の営業地区割り当て・解除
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

// 子地区の新規登録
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

// 子地区の削除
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

export function getCompanies<T>() {
  return request<T>("/companies");
}

export function getCompany<T>(companyId: string) {
  return request<T>(`/companies/${encodeURIComponent(companyId)}`);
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
    data,
  );
}

// 納品区分マスター表示順保存
export function reorderDeliveryCategories<T>(ids: string[]) {
  return request<T>(
    "/delivery-categories/reorder",
    "PUT",
    { ids },
  );
}