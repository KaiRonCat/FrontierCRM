import { ref, computed } from "vue";

export type CompanyTab =
  | "basic"
  | "contacts"
  | "deliveries"
  | "legacy"
  | "visits";

export interface CompanyWorkspaceTab {
  id: string;
  name: string;
}

export interface OpenCompanyPayload {
  id: string;
  name: string;
}

// 上限超過時の情報
export interface CompanyTabLimitExceeded {
  limit: number;
  currentCount: number;
  requestedCount: number;
  remainingCount: number;
}

// 会社詳細タブの推奨上限
export const DEFAULT_COMPANY_TAB_LIMIT = 30;

export function useCompanyTabs(
  onLimitExceeded?: (
    information: CompanyTabLimitExceeded
  ) => void
) {
  const companyTabs = ref<CompanyWorkspaceTab[]>([]);

  const activeCompanyTabId = ref<string | null>(null);

  const companyTabStates = ref<Record<string, CompanyTab>>({});

  const companyTabLimit = ref(DEFAULT_COMPANY_TAB_LIMIT);

  // 現在開いている会社タブ数
  const companyTabCount = computed(
    () => companyTabs.value.length
  );

  // あと何件開けるか
  const remainingCompanyTabs = computed(
    () =>
      Math.max(
        0,
        companyTabLimit.value - companyTabCount.value
      )
  );

  // 選択中の会社タブ
  const activeCompanyTab = computed(
    () =>
      companyTabs.value.find(
        (tab) => tab.id === activeCompanyTabId.value
      ) ?? null
  );

  // 会社タブの上限設定
  function setCompanyTabLimit(value: number): boolean {
    if (!Number.isSafeInteger(value) || value < 1) {
      return false;
    }

    companyTabLimit.value = value;
    return true;
  }

  // 会社タブが開いているか確認
  function hasCompanyTab(companyId: string): boolean {
    return companyTabs.value.some(
      (tab) => tab.id === companyId
    );
  }

  // 上限超過時の情報を呼び出し元へ通知
  function showCompanyTabLimitMessage(
    requestedCount: number
  ): void {
    onLimitExceeded?.({
      limit: companyTabLimit.value,
      currentCount: companyTabCount.value,
      requestedCount,
      remainingCount: remainingCompanyTabs.value,
    });
  }

  // 会社タブを1件追加
  function addCompanyTab(
    company: OpenCompanyPayload
  ): CompanyWorkspaceTab | null {
    if (!company?.id) return null;

    const existingTab = companyTabs.value.find(
      (tab) => tab.id === company.id
    );

    // 既に開いている会社は再利用
    if (existingTab) {
      return existingTab;
    }

    // 上限確認
    if (remainingCompanyTabs.value < 1) {
      showCompanyTabLimitMessage(1);
      return null;
    }

    const tab: CompanyWorkspaceTab = {
      id: company.id,
      name: company.name || "会社詳細",
    };

    companyTabs.value.push(tab);

    companyTabStates.value[company.id] = "basic";

    return tab;
  }

  // 選択した会社タブを一括追加
  function addSelectedCompanyTabs(
    companies: OpenCompanyPayload[]
  ): boolean {
    const uniqueCompanies = new Map<
      string,
      OpenCompanyPayload
    >();

    for (const company of companies) {
      if (!company?.id) continue;

      if (!hasCompanyTab(company.id)) {
        uniqueCompanies.set(company.id, company);
      }
    }

    const newCompanies = Array.from(
      uniqueCompanies.values()
    );

    // 上限を超える場合は追加しない
    if (
      newCompanies.length > remainingCompanyTabs.value
    ) {
      showCompanyTabLimitMessage(newCompanies.length);
      return false;
    }

    for (const company of newCompanies) {
      addCompanyTab(company);
    }

    return true;
  }

  // 会社タブを選択
  function selectCompanyTab(
    companyId: string
  ): CompanyWorkspaceTab | null {
    const tab = companyTabs.value.find(
      (item) => item.id === companyId
    );

    if (!tab) return null;

    activeCompanyTabId.value = tab.id;

    return tab;
  }

  // 会社詳細内の選択タブを変更
  function setCompanyTabState(
    companyId: string,
    tabId: CompanyTab
  ): void {
    if (!hasCompanyTab(companyId)) return;

    companyTabStates.value[companyId] = tabId;
  }

  // 会社タブを閉じる
  function closeCompanyTab(companyId: string) {
    const index = companyTabs.value.findIndex(
      (tab) => tab.id === companyId
    );

    if (index === -1) return null;

    const wasActive =
      activeCompanyTabId.value === companyId;

    companyTabs.value.splice(index, 1);

    delete companyTabStates.value[companyId];

    if (wasActive) {
      const nextTab =
        companyTabs.value[
          Math.min(
            index,
            companyTabs.value.length - 1
          )
        ] ?? null;

      activeCompanyTabId.value = nextTab?.id ?? null;
    }

    return {
      wasActive,
      nextTab: activeCompanyTab.value,
    };
  }

  // 会社詳細タブをすべて閉じる
  function closeAllCompanyTabs(): void {
    companyTabs.value = [];
    activeCompanyTabId.value = null;
    companyTabStates.value = {};
  }

  // すべての会社タブを初期化
  function resetCompanyTabs(): void {
    companyTabs.value = [];
    activeCompanyTabId.value = null;
    companyTabStates.value = {};
    companyTabLimit.value = DEFAULT_COMPANY_TAB_LIMIT;
  }

  return {
    companyTabs,
    activeCompanyTabId,
    companyTabStates,
    companyTabLimit,
    companyTabCount,
    remainingCompanyTabs,
    activeCompanyTab,
    setCompanyTabLimit,
    hasCompanyTab,
    addCompanyTab,
    addSelectedCompanyTabs,
    selectCompanyTab,
    setCompanyTabState,
    closeCompanyTab,
    closeAllCompanyTabs,
    resetCompanyTabs,
  };
}