import {
  computed,
  ref,
  type Ref,
} from "vue";

// 検索対象
export type SearchMode =
  | "name"
  | "phone"
  | "representative"
  | "note";

// 検索対象の正規化
export function normalizeSearchMode(
  value: unknown
): SearchMode {
  switch (value) {
    case "phone":
    case "representative":
    case "note":
      return value;

    default:
      return "name";
  }
}

// 会社情報
export interface Company {
  id: string;
  name?: string;
  kana?: string;
  postal_code?: string;
  address1?: string;
  address2?: string;
  tel?: string;
  fax?: string;
  mobile?: string;
  rep_name?: string;
  sales_note?: string;
  customer_note?: string;
  shitei_koujou?: string;
  ninshou_koujou?: string;
  shinkoukai?: string;
  group_name?: string;
  denwachou?: string;
  url?: string;
  rank?: string;
  software_id?: string | number;
  software_start_date?: string;
  software_years?: number | string;
  software_end_date?: string;
  b_software_id?: string | number;
  pref_code?: string;
  sales_area_id?: string | number;
  sales_area_name?: string | null;
  chiku_name?: string;
  [key: string]: unknown;
}

// 都道府県
export interface Prefecture {
  code: string;
  name: string;
  visible: boolean;
  sort_order: number;
}

// 営業エリアマスター
export interface SalesArea {
  id: string;
  prefecture_code: string;
  name: string;
  enabled: boolean;
  sort_order: number;
}

// 検索専用営業エリア
export interface SearchArea {
  prefecture_code: string | null;
  name: string;
}

// ソフトマスター
export interface Software {
  id: string;
  maker?: string;
  name_short: string;
  purpose: string;
  group_code?: number;
  sort_no: number;
  visible: boolean;
}

// 詳細検索条件
export interface SearchFilters {
  pref_code: string;
  sales_area_name: string;
  chiku_name: string;
  address: string;
  rank: string;
  software_id: string;
  b_software_id: string;
  contract_end_month: string;

  exclude_rank_x: boolean;
  exclude_software_mark: boolean;
  exclude_external: boolean;
  exclude_closed: boolean;
  exclude_elderly: boolean;
}

// 保存用検索設定
export interface SearchSettings extends SearchFilters {
  keyword: string;
  search_mode: SearchMode;
  pinned: boolean;
}

// 検索対象列
interface SearchColumn {
  key: string;
}

// 検索処理に必要なデータ
interface CompanySearchOptions {
  companies: Ref<Company[]>;
  prefectures: Ref<Prefecture[]>;
  searchAreas: Ref<SearchArea[]>;
  softwareMaster: Ref<Software[]>;
  columns: Ref<SearchColumn[]>;

  formatCell: (
    value: unknown,
    key: string
  ) => string;

  formatDate: (
    value: unknown,
    showDay: boolean
  ) => string;
}

// 検索条件の初期値
export function emptyFilters(): SearchFilters {
  return {
    pref_code: "",
    sales_area_name: "",
    chiku_name: "",
    address: "",
    rank: "",
    software_id: "",
    b_software_id: "",
    contract_end_month: "",

    exclude_rank_x: true,
    exclude_software_mark: true,
    exclude_external: true,
    exclude_closed: true,
    exclude_elderly: true,
  };
}

// 文字列の正規化
// 全角・半角、大文字・小文字、ひらがな・カタカナ
function normalizeText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase("ja")
    .replace(
      /[\u3041-\u3096]/g,
      (character) =>
        String.fromCharCode(
          character.charCodeAt(0) + 0x60
        )
    )
    .replace(/\s+/g, "");
}

// 電話番号の正規化
// 全角数字・ハイフン・空白などを統一
function normalizePhone(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/[^0-9]/g, "");
}

// ランクの正規化
function normalizeRank(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .toUpperCase();
}

// 除外対象ランクの判定
function isExcludedRank(value: unknown): boolean {
  const rank = normalizeRank(value);

  return [
    "✕",
    "×",
    "✖",
    "X",
  ].includes(rank);
}

// ランクの累積検索
function matchesRank(
  companyRank: unknown,
  selectedRank: string
): boolean {
  const rank = normalizeRank(companyRank);
  const selected = normalizeRank(selectedRank);

  if (!selected) {
    return true;
  }

  const rankOrder = [
    "A",
    "B",
    "C",
    "D",
  ];

  const selectedIndex =
    rankOrder.indexOf(selected);

  const companyIndex =
    rankOrder.indexOf(rank);

  // A～Dは選択ランク以上を表示
  if (selectedIndex >= 0) {
    return (
      companyIndex >= 0 &&
      companyIndex <= selectedIndex
    );
  }

  // その他のランクは完全一致
  return rank === selected;
}

export function useCompanySearch(
  options: CompanySearchOptions
) {
  const {
    companies,
    prefectures,
    searchAreas,
    softwareMaster,
    formatDate,
  } = options;

  // キーワード検索
  const keyword = ref("");

  // 検索対象
  const searchMode = ref<SearchMode>("name");

  // 詳細検索条件
  const filters = ref<SearchFilters>(
    emptyFilters()
  );

  // ソフトIDから略称を取得するためのマップ
  // 非表示のソフトも含める
  const softwareNameMap = computed(() =>
    new Map(
      softwareMaster.value.map((item) => [
        String(item.id),
        normalizeText(item.name_short),
      ])
    )
  );

  // 都道府県の選択肢
  const visiblePrefectures = computed(() =>
    prefectures.value
      .filter(
        (item) =>
          item.visible ||
          item.code === filters.value.pref_code
      )
      .sort(
        (a, b) =>
          a.sort_order - b.sort_order ||
          a.code.localeCompare(b.code)
      )
  );

  // 営業エリアの選択肢
  // 会社データの営業エリア名を使用
  // 営業エリアIDの有無には依存しない
  const availableSalesAreas = computed(() => {
    const prefCode =
      filters.value.pref_code;

    return [
      ...new Set(
        searchAreas.value
          .filter(
            (item) =>
              !prefCode ||
              String(
                item.prefecture_code ?? ""
              ).trim() === prefCode
          )
          .map(
            (item) =>
              String(
                item.name ?? ""
              ).trim()
          )
          .filter(Boolean)
      ),
    ].sort(
      (a, b) => a.localeCompare(b, "ja")
    );
  });

  // 市町村・地区の選択肢
  const availableDistricts = computed(() => {
    const {
      pref_code,
      sales_area_name,
    } = filters.value;

    return [
      ...new Set(
        companies.value
          .filter(
            (company) =>
              (
                !pref_code ||
                String(
                  company.pref_code ?? ""
                ).trim() === pref_code
              ) &&
              (
                !sales_area_name ||
                String(
                  company.sales_area_name ?? ""
                ).trim() === sales_area_name
              )
          )
          .map(
            (company) =>
              String(
                company.chiku_name ?? ""
              ).trim()
          )
          .filter(Boolean)
      ),
    ].sort(
      (a, b) => a.localeCompare(b, "ja")
    );
  });

  // 見込ランクの選択肢
  const availableRanks = computed(() =>
    [
      ...new Set(
        companies.value
          .map(
            (company) =>
              normalizeRank(company.rank)
          )
          .filter((rank) => rank !== "")
      ),
    ].sort(
      (a, b) => a.localeCompare(b, "ja")
    )
  );

  // プルダウン表示対象のソフト
  const visibleSoftware = computed(() =>
    softwareMaster.value.filter(
      (item) => item.visible !== false
    )
  );

  // 整備ソフトの選択肢
  const maintenanceSoftware = computed(() =>
    visibleSoftware.value.filter(
      (item) =>
        item.purpose.includes("整備") ||
        item.purpose.includes("両方")
    )
  );

  // 鈑金ソフトの選択肢
  const bodySoftware = computed(() =>
    visibleSoftware.value.filter(
      (item) =>
        item.purpose.includes("鈑金") ||
        item.purpose.includes("板金") ||
        item.purpose.includes("両方")
    )
  );

  // 除外条件の判定
  function matchesExclusions(
    company: Company,
    condition: SearchFilters
  ): boolean {
    // ランク「✕」を除外
    if (
      condition.exclude_rank_x &&
      isExcludedRank(company.rank)
    ) {
      return false;
    }

    // 整備ソフトの略称を取得
    const softwareName =
      softwareNameMap.value.get(
        String(company.software_id ?? "")
      ) ?? "";

    // 整備ソフト「※」を除外
    if (
      condition.exclude_software_mark &&
      softwareName.includes("※")
    ) {
      return false;
    }

    // 対外を除外
    if (
      condition.exclude_external &&
      softwareName.includes("対外")
    ) {
      return false;
    }

    // 閉鎖を除外
    if (
      condition.exclude_closed &&
      softwareName.includes("閉鎖")
    ) {
      return false;
    }

    // 高齢を除外
    if (
      condition.exclude_elderly &&
      softwareName.includes("高齢")
    ) {
      return false;
    }

    return true;
  }

  // 詳細検索条件の判定
  function matchesFilters(
    company: Company
  ): boolean {
    const condition = filters.value;

    // 除外条件
    if (
      !matchesExclusions(company, condition)
    ) {
      return false;
    }

    // 都道府県
    if (
      condition.pref_code &&
      String(company.pref_code ?? "").trim() !==
        condition.pref_code
    ) {
      return false;
    }

    // 営業エリア
    // IDではなく営業エリア名で完全一致検索
    if (
      condition.sales_area_name &&
      String(
        company.sales_area_name ?? ""
      ).trim() !== condition.sales_area_name
    ) {
      return false;
    }

    // 市町村・地区
    if (
      condition.chiku_name &&
      String(company.chiku_name ?? "").trim() !==
        condition.chiku_name
    ) {
      return false;
    }

    // 住所の部分一致検索
    if (condition.address.trim()) {
      const address = normalizeText(
        [
          company.address1,
          company.address2,
        ]
          .map((value) => String(value ?? ""))
          .join("")
      );

      const addressWord =
        normalizeText(condition.address);

      if (!address.includes(addressWord)) {
        return false;
      }
    }

    // ランクの累積検索
    if (
      !matchesRank(
        company.rank,
        condition.rank
      )
    ) {
      return false;
    }

    // 整備ソフト
    if (
      condition.software_id &&
      String(company.software_id ?? "") !==
        condition.software_id
    ) {
      return false;
    }

    // 鈑金ソフト
    if (
      condition.b_software_id &&
      String(company.b_software_id ?? "") !==
        condition.b_software_id
    ) {
      return false;
    }

    // 指定年月以前の契約終了データを対象にする
    if (condition.contract_end_month) {
      const endMonth = formatDate(
        company.software_end_date,
        false
      ).replace("/", "-");

      // 契約終了日が未設定の場合は対象外
      if (
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(endMonth)
      ) {
        return false;
      }

      if (
        endMonth > condition.contract_end_month
      ) {
        return false;
      }
    }

    return true;
  }

  // キーワード検索・詳細検索
  const filteredCompanies = computed(() => {
    const rawKeyword = keyword.value.trim();

    const searchWord = normalizeText(rawKeyword);

    const phoneWord = normalizePhone(rawKeyword);

    const mode = searchMode.value;

    // 備考検索は空白区切りのAND検索
    const noteWords = rawKeyword
      .split(/\s+/)
      .map(normalizeText)
      .filter(Boolean);

    return companies.value.filter((company) => {
      // 詳細検索条件
      if (!matchesFilters(company)) {
        return false;
      }

      // キーワード未入力
      if (!rawKeyword) {
        return true;
      }

      switch (mode) {
        // 会社名・フリガナ検索
        case "name":
          return [
            company.name,
            company.kana,
          ].some((value) =>
            normalizeText(value)
              .includes(searchWord)
          );

        // 電話・FAX・携帯電話検索
        case "phone":
          if (!phoneWord) {
            return false;
          }

          return [
            company.tel,
            company.fax,
            company.mobile,
          ].some((value) =>
            normalizePhone(value)
              .includes(phoneWord)
          );

        // 社長名・代表者名検索
        case "representative":
          return normalizeText(
            company.rep_name
          ).includes(searchWord);

        // 営業備考・顧客備考のあいまい検索
        case "note": {
          const notes = [
            normalizeText(company.sales_note),
            normalizeText(company.customer_note),
          ];

          return noteWords.every((word) =>
            notes.some((note) =>
              note.includes(word)
            )
          );
        }

        default:
          return false;
      }
    });
  });

  // 都道府県変更時に営業エリア・地区を解除
  function changePrefecture(): void {
    filters.value.sales_area_name = "";
    filters.value.chiku_name = "";
  }

  // 営業エリア変更時に地区を解除
  function changeSalesArea(): void {
    filters.value.chiku_name = "";
  }

  // 詳細検索条件クリア
  function clearFilters(): void {
    filters.value = emptyFilters();
  }

  return {
    keyword,
    searchMode,
    filters,

    visiblePrefectures,
    availableSalesAreas,
    availableDistricts,
    availableRanks,
    maintenanceSoftware,
    bodySoftware,

    filteredCompanies,

    changePrefecture,
    changeSalesArea,
    clearFilters,
  };
}
