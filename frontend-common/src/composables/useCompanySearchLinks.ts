interface CompanyLinkData {
  [key: string]: unknown;
}

interface PrefectureLinkData {
  code: string;
  name: string;
}

export function useCompanySearchLinks() {
  // 空欄・未設定値を除外
  function normalizeValue(value: unknown): string {
    const text = String(value ?? "").trim();

    if (
      text === "" ||
      text === "－" ||
      text === "-"
    ) {
      return "";
    }

    return text;
  }

  // Google検索URL
  function getGoogleSearchUrl(
    keyword: string
  ): string {
    const params = new URLSearchParams({
      q: keyword,
    });

    return `https://www.google.com/search?${params}`;
  }

  // Google Maps検索URL
  function getGoogleMapsUrl(
    address: string
  ): string {
    const params = new URLSearchParams({
      api: "1",
      query: address,
    });

    return `https://www.google.com/maps/search/?${params}`;
  }

  // 都道府県名を取得
  function getPrefectureName(
    company: CompanyLinkData,
    prefectures: PrefectureLinkData[]
  ): string {
    const code = normalizeValue(
      company.pref_code
    ).padStart(2, "0");

    const prefecture = prefectures.find(
      (item) =>
        String(item.code).padStart(2, "0") === code
    );

    return prefecture?.name ?? "";
  }

  // 一覧セルのリンクURLを取得
  function getCompanyCellLink(
    company: CompanyLinkData,
    columnKey: string,
    prefectures: PrefectureLinkData[]
  ): string | null {
    const value = normalizeValue(
      company[columnKey]
    );

    if (!value) {
      return null;
    }

    // 会社名：会社名＋都道府県名
    if (columnKey === "name") {
      const prefectureName =
        getPrefectureName(
          company,
          prefectures
        );

      const keyword = [
        value,
        prefectureName,
      ]
        .filter(Boolean)
        .join(" ");

      return getGoogleSearchUrl(keyword);
    }

    // 住所1・住所2：Google Maps
    if (
      columnKey === "address1" ||
      columnKey === "address2"
    ) {
      const address = [
        normalizeValue(company.address1),
        normalizeValue(company.address2),
      ]
        .filter(Boolean)
        .join(" ");

      return address
        ? getGoogleMapsUrl(address)
        : null;
    }

    // 電話番号：Google検索
    if (columnKey === "tel") {
      return getGoogleSearchUrl(value);
    }

    // その他の項目はリンクなし
    return null;
  }

  return {
    getCompanyCellLink,
  };
}
