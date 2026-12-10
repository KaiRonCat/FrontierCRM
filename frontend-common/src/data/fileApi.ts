import { auth } from "../firebase";

const API_BASE_URL = "/admin-api";

// ========================================
// ファイル情報
// ========================================

export interface CompanyFile {
  id: string | number;
  company_id: string | number;
  name: string;
  mime_type: string | null;
  size: string | number;
  note: string | null;
  created_by: string | number | null;
  created_at: string;
  updated_at: string | null;
  has_thumbnail: boolean;
}

// ========================================
// APIレスポンス
// ========================================

export interface CompanyFilesResponse {
  files: CompanyFile[];
}

export interface CompanyFileSaveResponse {
  success: boolean;
  file: CompanyFile;
}

export interface CompanyFileDeleteResponse {
  success: boolean;
}

export interface CompanyFileUpdateInput {
  name?: string;
  note?: string | null;
}

// ========================================
// API共通通信処理
// ========================================

async function request(
  path: string,
  method: string = "GET",
  body?: unknown
): Promise<Response> {
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error(
      "ログインしていません。"
    );
  }

  const idToken =
    await currentUser.getIdToken();

  const headers: Record<string, string> = {
    Authorization: `Bearer ${idToken}`,
  };

  let requestBody: BodyInit | undefined;

  if (body instanceof FormData) {
    requestBody = body;
  } else if (body !== undefined) {
    headers["Content-Type"] =
      "application/json";

    requestBody = JSON.stringify(body);
  }

  const response = await fetch(
    `${API_BASE_URL}${path}`,
    {
      method,
      headers,
      ...(requestBody !== undefined
        ? { body: requestBody }
        : {}),
    }
  );

  if (!response.ok) {
    let message =
      `API通信に失敗しました。（${response.status}）`;

    try {
      const result = await response.json();

      if (typeof result.error === "string") {
        message = result.error;
      }
    } catch {
      // JSON以外のエラー応答
    }

    throw new Error(message);
  }

  return response;
}

// ========================================
// JSON取得共通処理
// ========================================

async function requestJson<T>(
  path: string,
  method: string = "GET",
  body?: unknown
): Promise<T> {
  const response = await request(
    path,
    method,
    body
  );

  return (await response.json()) as T;
}

// ========================================
// ファイルAPIパス生成
// ========================================

function companyPath(
  companyId: string | number
): string {
  return `/files/${encodeURIComponent(
    String(companyId)
  )}`;
}

function filePath(
  companyId: string | number,
  fileId: string | number
): string {
  return (
    `${companyPath(companyId)}/` +
    encodeURIComponent(String(fileId))
  );
}

// ========================================
// 会社別ファイル一覧取得
// ========================================

export function getCompanyFiles(
  companyId: string | number
): Promise<CompanyFilesResponse> {
  return requestJson<CompanyFilesResponse>(
    companyPath(companyId)
  );
}

// ========================================
// ファイルアップロード
// ========================================

export function uploadCompanyFile(
  companyId: string | number,
  file: File,
  note?: string
): Promise<CompanyFileSaveResponse> {
  const formData = new FormData();

  formData.append(
    "file",
    file,
    file.name
  );

  if (note !== undefined) {
    formData.append("note", note);
  }

  return requestJson<CompanyFileSaveResponse>(
    companyPath(companyId),
    "POST",
    formData
  );
}

// ========================================
// サムネイル取得
// ========================================

export async function getCompanyFileThumbnail(
  companyId: string | number,
  fileId: string | number
): Promise<Blob> {
  const response = await request(
    `${filePath(companyId, fileId)}/thumbnail`
  );

  return response.blob();
}

// ========================================
// ファイル閲覧用データ取得
// ========================================

export async function getCompanyFileContent(
  companyId: string | number,
  fileId: string | number
): Promise<Blob> {
  const response = await request(
    `${filePath(companyId, fileId)}/view`
  );

  return response.blob();
}

// ========================================
// ファイルダウンロード
// ========================================

export async function downloadCompanyFile(
  companyId: string | number,
  fileId: string | number,
  fileName: string
): Promise<void> {
  const response = await request(
    `${filePath(companyId, fileId)}/download`
  );

  const blob = await response.blob();

  const objectUrl =
    URL.createObjectURL(blob);

  const link =
    document.createElement("a");

  link.href = objectUrl;
  link.download = fileName;

  document.body.appendChild(link);

  try {
    link.click();
  } finally {
    link.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1000);
  }
}

// ========================================
// 画像回転・保存
// ========================================

export function rotateCompanyFile(
  companyId: string | number,
  fileId: string | number
): Promise<CompanyFileSaveResponse> {
  return requestJson<CompanyFileSaveResponse>(
    `${filePath(companyId, fileId)}/rotate`,
    "POST"
  );
}

// ========================================
// ファイル名・備考更新
// ========================================

export function updateCompanyFile(
  companyId: string | number,
  fileId: string | number,
  data: CompanyFileUpdateInput
): Promise<CompanyFileSaveResponse> {
  return requestJson<CompanyFileSaveResponse>(
    filePath(companyId, fileId),
    "PATCH",
    data
  );
}

// ========================================
// ファイル論理削除
// ========================================

export function deleteCompanyFile(
  companyId: string | number,
  fileId: string | number
): Promise<CompanyFileDeleteResponse> {
  return requestJson<CompanyFileDeleteResponse>(
    filePath(companyId, fileId),
    "DELETE"
  );
}
