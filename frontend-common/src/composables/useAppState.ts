import {
  watch,
  onBeforeUnmount,
  type Ref,
} from "vue";

import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";

import { db } from "../firebase";

import {
  DEFAULT_COMPANY_TAB_LIMIT,
  type CompanyTab,
  type CompanyWorkspaceTab,
} from "./useCompanyTabs";

export type AppPage =
  | "dashboard"
  | "admin"
  | "customers"
  | "sales"
  | "contracts"
  | "products"
  | "maintenance"
  | "schedule"
  | "todo"
  | "notices"
  | "shared";

export const pageTitles: Record<AppPage, string> = {
  dashboard: "Dashboard",
  admin: "管理者用",
  customers: "検索一覧",
  sales: "営業管理",
  contracts: "履歴・対応一覧",
  products: "製品管理",
  maintenance: "保守管理",
  schedule: "スケジュール",
  todo: "ToDo",
  notices: "お知らせ",
  shared: "共有情報",
};

interface SavedAppState {
  currentPage: AppPage;
  pageTitle: string;
  companyTabs: CompanyWorkspaceTab[];
  activeCompanyTabId: string | null;
  companyTabStates: Record<string, CompanyTab>;
  companyTabLimit: number;
}

interface AppStateUser {
  userId: string;
  role: string;
}

interface AppStateOptions {
  currentUser: Readonly<Ref<AppStateUser | null>>;
  currentPage: Ref<AppPage>;
  pageTitle: Ref<string>;
  companyTabs: Ref<CompanyWorkspaceTab[]>;
  activeCompanyTabId: Ref<string | null>;
  companyTabStates: Ref<Record<string, CompanyTab>>;
  companyTabLimit: Readonly<Ref<number>>;
  activeCompanyTab: Readonly<
    Ref<CompanyWorkspaceTab | null | undefined>
  >;
  setCompanyTabLimit: (value: number) => boolean;
}

export function useAppState(options: AppStateOptions) {
  const {
    currentUser,
    currentPage,
    pageTitle,
    companyTabs,
    activeCompanyTabId,
    companyTabStates,
    companyTabLimit,
    activeCompanyTab,
    setCompanyTabLimit,
  } = options;

  let stateSaveTimer:
    ReturnType<typeof setTimeout> | null = null;

  let appStateRestoring = false;

  // 会社詳細タブの種類を確認
  function isCompanyTab(
    value: unknown
  ): value is CompanyTab {
    return (
      value === "basic" ||
      value === "contacts" ||
      value === "deliveries" ||
      value === "legacy" ||
      value === "visits"
    );
  }

  // ローカル保存用キー
  function stateStorageKey(): string {
    return `frontier-app-state-${currentUser.value?.userId ?? ""}`;
  }

  // 現在の画面設定を取得
  function getAppState(): SavedAppState {
    return {
      currentPage: currentPage.value,
      pageTitle: pageTitle.value,

      companyTabs: companyTabs.value.map(
        (tab) => ({ ...tab })
      ),

      activeCompanyTabId: activeCompanyTabId.value,

      companyTabStates: {
        ...companyTabStates.value,
      },

      companyTabLimit: companyTabLimit.value,
    };
  }

  // 保存予約を解除
  function clearStateSaveTimer(): void {
    if (stateSaveTimer) {
      clearTimeout(stateSaveTimer);
      stateSaveTimer = null;
    }
  }

  // 復元処理中の状態を設定
  function setAppStateRestoring(
    value: boolean
  ): void {
    appStateRestoring = value;
  }

  // 画面設定を保存
  async function saveAppState(): Promise<void> {
    if (
      !currentUser.value ||
      appStateRestoring
    ) {
      return;
    }

    const state = getAppState();
    const userId = currentUser.value.userId;

    // ローカル保存
    try {
      localStorage.setItem(
        stateStorageKey(),
        JSON.stringify(state)
      );
    } catch (error) {
      console.error(
        "ローカル画面設定保存エラー:",
        error
      );
    }

    // Firestore保存
    try {
      await setDoc(
        doc(db, "user_settings", userId),
        {
          last_page: state.currentPage,
          last_page_title: state.pageTitle,
          last_tabs: state.companyTabs,
          active_tab_id: state.activeCompanyTabId,
          company_tab_states: state.companyTabStates,
          company_tab_limit: state.companyTabLimit,
          updated_at: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (error) {
      console.error(
        "画面設定保存エラー:",
        error
      );
    }
  }

  // 画面設定を復元
  async function restoreAppState(): Promise<void> {
    if (!currentUser.value) return;

    let saved: Partial<SavedAppState> = {};

    try {
      const snapshot = await getDoc(
        doc(
          db,
          "user_settings",
          currentUser.value.userId
        )
      );

      if (snapshot.exists()) {
        const data = snapshot.data();

        saved = {
          currentPage: data.last_page,
          pageTitle: data.last_page_title,
          companyTabs: data.last_tabs,
          activeCompanyTabId: data.active_tab_id,
          companyTabStates: data.company_tab_states,
          companyTabLimit: data.company_tab_limit,
        };
      } else {
        const local = localStorage.getItem(
          stateStorageKey()
        );

        if (local) {
          saved = JSON.parse(local) as SavedAppState;
        }
      }
    } catch (error) {
      console.error(
        "画面設定復元エラー:",
        error
      );

      try {
        const local = localStorage.getItem(
          stateStorageKey()
        );

        if (local) {
          saved = JSON.parse(local) as SavedAppState;
        }
      } catch {
        saved = {};
      }
    }

    // 会社詳細タブの上限を復元
    const restoredLimit = saved.companyTabLimit;

    if (
      typeof restoredLimit !== "number" ||
      !setCompanyTabLimit(restoredLimit)
    ) {
      setCompanyTabLimit(
        DEFAULT_COMPANY_TAB_LIMIT
      );
    }

    // 有効なページ
    const validPages: AppPage[] = [
      "dashboard",
      "admin",
      "customers",
      "sales",
      "contracts",
      "products",
      "maintenance",
      "schedule",
      "todo",
      "notices",
      "shared",
    ];

    const restoredPage = validPages.includes(
      saved.currentPage as AppPage
    )
      ? saved.currentPage as AppPage
      : "dashboard";

    // 会社詳細タブを復元
    const restoredTabs = Array.isArray(
      saved.companyTabs
    )
      ? saved.companyTabs.filter(
          (tab): tab is CompanyWorkspaceTab =>
            !!tab &&
            typeof tab.id === "string" &&
            typeof tab.name === "string"
        )
      : [];

    // 会社ごとの詳細画面選択状態を復元
    const restoredTabStates:
      Record<string, CompanyTab> = {};

    if (
      saved.companyTabStates &&
      typeof saved.companyTabStates === "object" &&
      !Array.isArray(saved.companyTabStates)
    ) {
      for (
        const [companyId, tabId]
        of Object.entries(saved.companyTabStates)
      ) {
        if (isCompanyTab(tabId)) {
          restoredTabStates[companyId] = tabId;
        }
      }
    }

    // 上限を下げても既存タブは維持
    companyTabs.value = restoredTabs;
    companyTabStates.value = restoredTabStates;

    // 選択中の会社タブを復元
    activeCompanyTabId.value =
      restoredTabs.some(
        (tab) => tab.id === saved.activeCompanyTabId
      )
        ? saved.activeCompanyTabId ?? null
        : restoredTabs[0]?.id ?? null;

    // 最後に表示していた画面を復元
    if (
      restoredPage === "sales" &&
      !activeCompanyTabId.value
    ) {
      currentPage.value = "customers";
    } else if (
      restoredPage === "admin" &&
      currentUser.value?.role !== "admin"
    ) {
      currentPage.value = "dashboard";
    } else {
      currentPage.value = restoredPage;
    }

    // ページタイトルを復元
    pageTitle.value =
      currentPage.value === "sales"
        ? activeCompanyTab.value?.name ??
          pageTitles.sales
        : pageTitles[currentPage.value];
  }

  // 画面設定の保存予約
  function scheduleStateSave(): void {
    if (
      !currentUser.value ||
      appStateRestoring
    ) {
      return;
    }

    clearStateSaveTimer();

    stateSaveTimer = setTimeout(() => {
      stateSaveTimer = null;
      void saveAppState();
    }, 500);
  }

  // 画面設定の変更を監視
  watch(
    [
      currentPage,
      pageTitle,
      companyTabs,
      activeCompanyTabId,
      companyTabStates,
      companyTabLimit,
    ],
    scheduleStateSave,
    { deep: true }
  );

  // 終了処理
  onBeforeUnmount(() => {
    clearStateSaveTimer();
  });

  return {
    getAppState,
    saveAppState,
    restoreAppState,
    scheduleStateSave,
    clearStateSaveTimer,
    setAppStateRestoring,
  };
}
