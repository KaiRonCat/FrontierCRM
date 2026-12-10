import { ref } from "vue";

import {
  getCompanies,
} from "../data/adminApi";

import type {
  Company,
  Prefecture,
  SalesArea,
  SearchArea,
  Software,
} from "./useCompanySearch";

// 検索用マスター取得結果
interface SearchMastersResponse {
  software: Record<string, unknown>[];
  prefectures: Prefecture[];
  areas: Record<string, unknown>[];
  searchAreas?: SearchArea[];
}

// 会社一覧取得結果
interface CompanyListResponse extends SearchMastersResponse {
  companies: Record<string, unknown>[];
}

export function useCompanySearchData() {
  // 会社情報・検索用マスター
  const companies = ref<Company[]>([]);
  const prefectures = ref<Prefecture[]>([]);
  const salesAreas = ref<SalesArea[]>([]);
  const searchAreas = ref<SearchArea[]>([]);
  const softwareMaster = ref<Software[]>([]);

  // ソフトIDと略称の対応
  const softwareNames = ref<Map<string, string>>(
    new Map()
  );

  // 読み込み状態
  const isLoading = ref(false);
  const errorMessage = ref("");

  // マスター再取得状態
  const isRefreshingMasters = ref(false);
  const masterErrorMessage = ref("");

  // 検索用マスター反映共通処理
  function applySearchMasters(
    response: SearchMastersResponse
  ): void {
    // ソフトIDと略称の対応表
    // 非表示のソフトも含める
    const names = new Map<string, string>();

    response.software.forEach((item) => {
      const nameShort = item.name_short;

      if (
        nameShort !== null &&
        nameShort !== undefined &&
        String(nameShort).trim() !== ""
      ) {
        names.set(
          String(item.id),
          String(nameShort)
        );
      }
    });

    // ソフトマスター
    // 表示・非表示に関係なく取得する
    const nextSoftwareMaster = response.software
      .map((item) => ({
        id: String(item.id),
        maker: String(item.maker ?? ""),
        name_short: String(item.name_short ?? ""),
        purpose: String(item.purpose ?? ""),
        group_code: Number(item.group_code ?? 0),
        sort_no: Number(item.sort_no ?? 0),
        visible: item.visible !== false,
      }))
      .filter((item) => item.name_short !== "")
      .sort(
        (a, b) =>
          a.sort_no - b.sort_no ||
          a.name_short.localeCompare(
            b.name_short,
            "ja"
          )
      );

    // 都道府県マスター
    const nextPrefectures =
      response.prefectures ?? [];

    // 営業エリアマスター
    const nextSalesAreas = (response.areas ?? [])
      .map((item) => ({
        id: String(item.id),
        prefecture_code: String(
          item.prefecture_code ?? ""
        ).trim(),
        name: String(item.name ?? ""),
        enabled: item.enabled === true,
        sort_order: Number(item.sort_order ?? 0),
      }));

    // 取得したマスターを反映
    softwareNames.value = names;
    softwareMaster.value = nextSoftwareMaster;
    prefectures.value = nextPrefectures;
    salesAreas.value = nextSalesAreas;
  }

  // 会社一覧反映共通処理
  function applyCompanies(
    response: CompanyListResponse
  ): void {
    companies.value = response.companies
      .map(
        (item) => ({
          ...item,
          id: String(item.id),
        }) as Company
      )
      .filter(
        (company) =>
          company.deleted_at === null ||
          company.deleted_at === undefined ||
          company.deleted_at === ""
      )
      .sort(
        (a, b) =>
          String(a.name ?? "").localeCompare(
            String(b.name ?? ""),
            "ja"
          )
      );
  }

  // 検索専用営業エリア反映
  function applySearchAreas(
    response: SearchMastersResponse
  ): void {
    // APIから取得した営業エリア文字列一覧
    // 未対応のAPIでは会社データから取得する
    const source =
      response.searchAreas ??
      companies.value.map((company) => ({
        prefecture_code: String(
          company.pref_code ?? ""
        ).trim(),
        name: String(
          company.sales_area_name ?? ""
        ).trim(),
      }));

    // 都道府県と営業エリア名の組み合わせで重複除去
    const uniqueAreas =
      new Map<string, SearchArea>();

    for (const item of source) {
      const prefectureCode = String(
        item.prefecture_code ?? ""
      ).trim();

      const name = String(
        item.name ?? ""
      ).trim();

      // 営業エリア名が未設定の場合は対象外
      if (!name) {
        continue;
      }

      const key = JSON.stringify([
        prefectureCode,
        name,
      ]);

      uniqueAreas.set(key, {
        prefecture_code: prefectureCode,
        name,
      });
    }

    // 検索専用営業エリア一覧
    searchAreas.value = [
      ...uniqueAreas.values(),
    ].sort(
      (a, b) =>
        String(
          a.prefecture_code ?? ""
        ).localeCompare(
          String(b.prefecture_code ?? "")
        ) ||
        a.name.localeCompare(b.name, "ja")
    );
  }

  // 会社一覧・検索用マスター取得
  async function loadCompanies(): Promise<boolean> {
    isLoading.value = true;
    errorMessage.value = "";
    masterErrorMessage.value = "";

    try {
      const response =
        await getCompanies<CompanyListResponse>();

      // 検索用マスター反映
      applySearchMasters(response);

      // 会社一覧反映
      applyCompanies(response);

      // 検索専用営業エリア反映
      applySearchAreas(response);

      return true;
    } catch (error) {
      console.error(
        "会社一覧取得エラー:",
        error
      );

      errorMessage.value =
        "会社一覧を取得できませんでした。";

      return false;
    } finally {
      isLoading.value = false;
    }
  }

  // 検索用マスター・会社一覧の再取得
  // 営業エリアの振分結果を会社一覧にも反映する
  async function refreshSearchMasters(): Promise<boolean> {
    // 重複取得防止
    if (
      isLoading.value ||
      isRefreshingMasters.value
    ) {
      return false;
    }

    isRefreshingMasters.value = true;
    masterErrorMessage.value = "";

    try {
      const response =
        await getCompanies<CompanyListResponse>();

      // 検索用マスター反映
      applySearchMasters(response);

      // 最新の会社一覧反映
      applyCompanies(response);

      // 最新の営業エリア文字列一覧反映
      applySearchAreas(response);

      return true;
    } catch (error) {
      console.error(
        "検索用マスター再取得エラー:",
        error
      );

      masterErrorMessage.value =
        "検索用マスターを更新できませんでした。";

      return false;
    } finally {
      isRefreshingMasters.value = false;
    }
  }

  return {
    companies,
    prefectures,
    salesAreas,
    searchAreas,
    softwareMaster,
    softwareNames,
    isLoading,
    errorMessage,
    isRefreshingMasters,
    masterErrorMessage,
    loadCompanies,
    refreshSearchMasters,
  };
}
