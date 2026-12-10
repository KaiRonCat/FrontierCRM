import {
  ref,
  watch,
  nextTick,
  onBeforeUnmount,
  type Ref,
} from "vue";

import {
  getCompanyLayoutSettings,
  saveCompanyLayoutSettings,
  type CompanyLayoutSettings,
} from "../data/adminApi";

import type {
  SortDirection,
} from "./useCompanySort";

// 列設定の型定義
type ColumnSetting =
  CompanyLayoutSettings["columns"][number];

// 一覧表示設定管理
interface CompanySearchLayoutOptions {
  columns: Ref<ColumnSetting[]>;

  pageSize: Ref<number>;

  sortKey: Ref<string>;

  sortDirection: Ref<SortDirection>;

  restoreColumnSettings: (
    settings: ColumnSetting[]
  ) => void;
}

// API取得結果
interface LayoutSettingsResponse {
  settings: Partial<CompanyLayoutSettings>;
}

export function useCompanySearchLayout(
  options: CompanySearchLayoutOptions
) {
  const {
    columns,
    pageSize,
    sortKey,
    sortDirection,
    restoreColumnSettings,
  } = options;

  // 設定読み込み完了状態
  const layoutReady = ref(false);

  // 設定保存中
  const layoutSaving = ref(false);

  // 設定エラー
  const layoutError = ref("");

  // 自動保存タイマー
  let saveTimer:
    ReturnType<typeof setTimeout> | null = null;

  // 保存処理を順番に実行する
  let saveQueue: Promise<void> =
    Promise.resolve();

  // 現在の一覧表示設定を取得
  function getLayoutSettings(): CompanyLayoutSettings {
    return {
      columns: columns.value.map((column) => ({
        key: column.key,
        label: column.label,
        visible: column.visible,

        ...(typeof column.width === "number"
          ? { width: column.width }
          : {}),
      })),

      page_size: pageSize.value,

      sort_key: sortKey.value,

      sort_direction: sortDirection.value,
    };
  }

  // 一覧表示設定を保存
  function saveLayoutSettings(): Promise<void> {
    if (!layoutReady.value) {
      return Promise.resolve();
    }

    const settings = getLayoutSettings();

    saveQueue = saveQueue.then(async () => {
      layoutSaving.value = true;

      try {
        await saveCompanyLayoutSettings<{
          success: boolean;
        }>(settings);

        layoutError.value = "";
      } catch (error) {
        console.error(
          "会社一覧表示設定の保存エラー:",
          error
        );

        layoutError.value =
          "会社一覧表示設定を保存できませんでした。";
      } finally {
        layoutSaving.value = false;
      }
    });

    return saveQueue;
  }

  // 自動保存を予約
  function scheduleLayoutSave(): void {
    if (!layoutReady.value) {
      return;
    }

    if (saveTimer !== null) {
      clearTimeout(saveTimer);
    }

    saveTimer = setTimeout(() => {
      saveTimer = null;

      void saveLayoutSettings();
    }, 500);
  }

  // 一覧表示設定を復元
  async function restoreLayoutSettings(): Promise<void> {
    layoutReady.value = false;

    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }

    try {
      const response =
        await getCompanyLayoutSettings<
          LayoutSettingsResponse
        >();

      const settings = response.settings ?? {};

      // 列順・列幅・表示状態・ラベル名
      if (Array.isArray(settings.columns)) {
        restoreColumnSettings(
          settings.columns
        );
      }

      // ページ表示件数
      if (
        typeof settings.page_size === "number" &&
        Number.isSafeInteger(settings.page_size) &&
        settings.page_size >= 1
      ) {
        pageSize.value = settings.page_size;
      }

      // 並び替え対象列
      const savedSortKey =
        typeof settings.sort_key === "string"
          ? settings.sort_key
          : "";

      const validSortKey = columns.value.some(
        (column) =>
          column.key === savedSortKey
      );

      sortKey.value = validSortKey
        ? savedSortKey
        : "";

      // 並び替え方向
      sortDirection.value =
        validSortKey &&
        settings.sort_direction === "desc"
          ? "desc"
          : "asc";

      // 復元時の変更による自動保存を防止
      await nextTick();

      layoutError.value = "";

      layoutReady.value = true;
    } catch (error) {
      console.error(
        "会社一覧表示設定の復元エラー:",
        error
      );

      layoutError.value =
        "会社一覧表示設定を取得できませんでした。";

      // 取得失敗時は既存の保存設定を上書きしない
      layoutReady.value = false;
    }
  }

  // 一覧表示設定の変更を監視
  watch(
    [
      columns,
      pageSize,
      sortKey,
      sortDirection,
    ],
    () => {
      scheduleLayoutSave();
    },
    {
      deep: true,
    }
  );

  // 画面終了時に未保存の変更を保存
  onBeforeUnmount(() => {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);

      saveTimer = null;

      void saveLayoutSettings();
    }
  });

  return {
    layoutReady,
    layoutSaving,
    layoutError,
    getLayoutSettings,
    saveLayoutSettings,
    restoreLayoutSettings,
  };
}
