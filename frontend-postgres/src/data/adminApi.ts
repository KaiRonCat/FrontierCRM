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
export function sendInitialPasswordEmail<T>(userId: string) {
  return request<T>(
    `/employees/${encodeURIComponent(userId)}/send-initial-email`,
    "POST"
  );
}

// 会社一覧・ソフトウェアマスター取得
export function getCompanies<T>() {
  return request<T>("/companies");
}

// 会社詳細取得
export function getCompany<T>(companyId: string) {
  return request<T>(
    `/companies/${encodeURIComponent(companyId)}`
  );
}
