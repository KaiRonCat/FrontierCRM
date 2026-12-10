import {
  ref,
  watch,
  nextTick,
  onBeforeUnmount,
  type Ref,
} from "vue";

import {
  auth,
} from "../firebase";

import {
  getCompanySearchSettings,
  saveCompanySearchSettings,
} from "../data/adminApi";

import {
  normalizeSearchMode,
  type SearchMode,
  type SearchFilters,
  type SearchSettings,
} from "./useCompanySearch";

// 検索パネルの状態
interface FilterState {
  open: boolean;
  pinned: boolean;
}

// 検索設定管理に必要な情報
interface CompanySearchSettingsOptions {
  keyword: Ref<string>;
  searchMode: Ref<SearchMode>;
  filters: Ref<SearchFilters>;
  currentPage: Ref<number>;

  onFilterStateChange: (
    state: FilterState
  ) => void;
}

export function useCompanySearchSettings(
  options: CompanySearchSettingsOptions
) {
  const {
    keyword,
    searchMode,
    filters,
    currentPage,
    onFilterStateChange,
  } = options;

  // ログインユーザー
  const ownerUid = auth.currentUser?.uid;

  // 詳細検索パネルの状態
  const filterOpen = ref(false);
  const filterPinned = ref(false);

  // 検索設定の状態
  const settingsReady = ref(false);
  const settingsError = ref("");

  // 自動保存タイマー
  let settingsSaveTimer:
    ReturnType<typeof setTimeout> | null = null;

  // 保存処理の実行順序を管理
  let saveQueue: Promise<void> = Promise.resolve();

  // ログインユーザーが変更されていないか確認
  function isSameUser(): boolean {
    return (
      !!ownerUid &&
      auth.currentUser?.uid === ownerUid
    );
  }

  // 詳細検索欄の状態通知
  function notifyFilterState(): void {
    onFilterStateChange({
      open: filterOpen.value,
      pinned: filterPinned.value,
    });
  }

  // 詳細検索欄の開閉
  function toggleFilters(): void {
    if (filterPinned.value) return;

    filterOpen.value = !filterOpen.value;

    notifyFilterState();
  }

  // ピン留め切り替え
  function togglePin(): void {
    filterPinned.value = !filterPinned.value;

    if (filterPinned.value) {
      filterOpen.value = true;
    }

    notifyFilterState();
    scheduleSettingsSave();
  }

  // 保存する検索設定
  function getSearchSettings(): SearchSettings {
    return {
      keyword: keyword.value,
      search_mode: searchMode.value,
      ...filters.value,
      pinned: filterPinned.value,
    };
  }

  // ユーザー別検索設定保存
  function saveSettings(): void {
    if (
      !settingsReady.value ||
      !isSameUser()
    ) {
      return;
    }

    const settings = getSearchSettings();

    saveQueue = saveQueue.then(async () => {
      if (!isSameUser()) {
        return;
      }

      try {
        await saveCompanySearchSettings(settings);

        settingsError.value = "";
      } catch (error) {
        console.error(
          "会社検索設定保存エラー:",
          error
        );

        settingsError.value =
          "検索設定を保存できませんでした。";
      }
    });
  }

  // 検索設定の自動保存
  function scheduleSettingsSave(): void {
    if (
      !settingsReady.value ||
      !isSameUser()
    ) {
      return;
    }

    if (settingsSaveTimer) {
      clearTimeout(settingsSaveTimer);
    }

    settingsSaveTimer = setTimeout(() => {
      settingsSaveTimer = null;
      saveSettings();
    }, 500);
  }

  // ユーザー別検索設定復元
  async function restoreSettings(): Promise<void> {
    settingsReady.value = false;

    if (settingsSaveTimer) {
      clearTimeout(settingsSaveTimer);
      settingsSaveTimer = null;
    }

    try {
      const response =
        await getCompanySearchSettings<{
          settings: Partial<SearchSettings>;
        }>();

      if (!isSameUser()) {
        return;
      }

      const settings = response.settings ?? {};

      // 検索キーワード
      keyword.value =
        typeof settings.keyword === "string"
          ? settings.keyword
          : "";

      // 検索対象
      searchMode.value = normalizeSearchMode(
        settings.search_mode
      );

      // 詳細検索条件
      filters.value = {
        pref_code: String(
          settings.pref_code ?? ""
        ),

        // 営業エリア名を文字列で復元
        sales_area_name:
          typeof settings.sales_area_name === "string"
            ? settings.sales_area_name.trim()
            : "",

        chiku_name: String(
          settings.chiku_name ?? ""
        ),

        address: String(
          settings.address ?? ""
        ),

        rank: String(
          settings.rank ?? ""
        ),

        software_id: String(
          settings.software_id ?? ""
        ),

        b_software_id: String(
          settings.b_software_id ?? ""
        ),

        contract_end_month:
          typeof settings.contract_end_month === "string" &&
          /^\d{4}-(0[1-9]|1[0-2])$/.test(
            settings.contract_end_month
          )
            ? settings.contract_end_month
            : "",

        // ランク「✕」の除外
        exclude_rank_x:
          settings.exclude_rank_x !== false,

        // 整備ソフト「※」の除外
        exclude_software_mark:
          settings.exclude_software_mark !== false,

        // 対外の除外
        exclude_external:
          settings.exclude_external !== false,

        // 閉鎖の除外
        exclude_closed:
          settings.exclude_closed !== false,

        // 高齢の除外
        exclude_elderly:
          settings.exclude_elderly !== false,
      };

      filterPinned.value =
        settings.pinned === true;

      filterOpen.value =
        filterPinned.value;

      notifyFilterState();

      // 復元時の変更による自動保存を防止
      await nextTick();

      settingsError.value = "";

      settingsReady.value = isSameUser();
    } catch (error) {
      console.error(
        "会社検索設定取得エラー:",
        error
      );

      settingsError.value =
        "検索設定を取得できませんでした。";

      settingsReady.value = false;
    }
  }

  // キーワード・検索対象変更
  watch(
    [
      keyword,
      searchMode,
    ],
    () => {
      currentPage.value = 1;

      scheduleSettingsSave();
    }
  );

  // 詳細検索条件変更
  watch(
    filters,
    () => {
      currentPage.value = 1;

      scheduleSettingsSave();
    },
    { deep: true }
  );

  // 画面終了時の検索設定保存
  onBeforeUnmount(() => {
    if (settingsSaveTimer) {
      clearTimeout(settingsSaveTimer);

      settingsSaveTimer = null;

      saveSettings();
    }
  });

  return {
    filterOpen,
    filterPinned,
    settingsReady,
    settingsError,

    toggleFilters,
    togglePin,

    getSearchSettings,
    saveSettings,
    scheduleSettingsSave,
    restoreSettings,
  };
}
