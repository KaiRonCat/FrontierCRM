// 郵便番号・住所検索API
// 外部サービス：ポストくん

const API_BASE_URL =
  "https://postcode.teraren.com";

export interface PostalAddress {
  postal_code: string;
  pref_code: string;
  jis_code: string;
  prefecture: string;
  city: string;
  town: string;
  address: string;
}

interface PostalApiRecord {
  new?: string;
  jis?: string;
  prefecture?: string;
  city?: string;
  suburb?: string;
}

// 郵便番号を半角数字へ変換
function normalizePostalCode(
  value: string
): string {
  return value
    .normalize("NFKC")
    .replace(/[-\s]/g, "");
}

// 郵便番号を3-4形式へ変換
export function formatPostalCode(
  value: string
): string {
  const code =
    normalizePostalCode(value);

  if (!/^\d{7}$/.test(code)) {
    return value;
  }

  return (
    code.slice(0, 3) +
    "-" +
    code.slice(3)
  );
}

// APIのデータを共通形式へ変換
function convertAddress(
  record: PostalApiRecord
): PostalAddress | null {
  const code =
    normalizePostalCode(
      String(record.new ?? "")
    );

  if (!/^\d{7}$/.test(code)) {
    return null;
  }

  const jisCode =
    String(record.jis ?? "");

  const prefecture =
    String(record.prefecture ?? "");

  const city =
    String(record.city ?? "");

  let town =
    String(record.suburb ?? "");

  if (
    town === "以下に掲載がない場合"
  ) {
    town = "";
  }

  return {
    postal_code:
      formatPostalCode(code),

    pref_code:
      jisCode.slice(0, 2),

    jis_code:
      jisCode,

    prefecture,

    city,

    town,

    address:
      prefecture + city + town,
  };
}

// API通信共通処理
async function requestPostalApi(
  url: string
): Promise<unknown> {
  const controller =
    new AbortController();

  const timeout =
    setTimeout(() => {
      controller.abort();
    }, 10000);

  try {
    const response =
      await fetch(url, {
        method: "GET",

        headers: {
          Accept: "application/json",
        },

        credentials: "omit",

        referrerPolicy: "no-referrer",

        signal:
          controller.signal,
      });

    if (response.status === 404) {
      return [];
    }

    if (!response.ok) {
      throw new Error(
        "郵便番号検索サービスに接続できませんでした。"
      );
    }

    return await response.json();
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === "AbortError"
    ) {
      throw new Error(
        "郵便番号検索がタイムアウトしました。"
      );
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

// 検索結果の変換・重複除去
function convertResults(
  data: unknown
): PostalAddress[] {
  const records =
    Array.isArray(data)
      ? data
      : [data];

  const results =
    new Map<string, PostalAddress>();

  for (const record of records) {
    if (
      !record ||
      typeof record !== "object"
    ) {
      continue;
    }

    const address =
      convertAddress(
        record as PostalApiRecord
      );

    if (!address) {
      continue;
    }

    const key = [
      address.postal_code,
      address.jis_code,
      address.address,
    ].join("|");

    results.set(
      key,
      address
    );
  }

  return [...results.values()];
}

// 郵便番号から住所を検索
export async function searchByPostalCode(
  value: string
): Promise<PostalAddress[]> {
  const code =
    normalizePostalCode(value);

  if (!/^\d{7}$/.test(code)) {
    return [];
  }

  const url =
    new URL(
      `${API_BASE_URL}/postcodes.json`
    );

  url.searchParams.set(
    "s",
    code
  );

  url.searchParams.set(
    "per",
    "100"
  );

  const data =
    await requestPostalApi(
      url.toString()
    );

  return convertResults(data)
    .filter(
      (item) =>
        normalizePostalCode(
          item.postal_code
        ) === code
    );
}

// 住所・地名から郵便番号を検索
export async function searchByAddress(
  value: string
): Promise<PostalAddress[]> {
  const keyword =
    value
      .normalize("NFKC")
      .trim();

  if (!keyword) {
    return [];
  }

  const url =
    new URL(
      `${API_BASE_URL}/postcodes.json`
    );

  url.searchParams.set(
    "s",
    keyword
  );

  url.searchParams.set(
    "per",
    "100"
  );

  const data =
    await requestPostalApi(
      url.toString()
    );

  return convertResults(data);
}
