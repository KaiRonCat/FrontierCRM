<script setup lang="ts">
import {
  ref,
  computed,
  watch,
  provide,
  nextTick,
  onBeforeUnmount,
} from "vue";

import {
  useCompanyTabs,
  type CompanyTab,
  type OpenCompanyPayload,
  type CompanyTabLimitExceeded,
} from "./composables/useCompanyTabs";

import {
  useAppState,
  pageTitles,
  type AppPage,
} from "./composables/useAppState";

import { useAppAuth } from "./composables/useAppAuth";

import {
  useCompanyHeader,
  type CompanyHeaderField,
} from "./composables/useCompanyHeader";

import {
  deleteCompany,
} from "./data/adminApi";

import LoginView from "./views/login/LoginView.vue";
import Dashboard from "./views/dashboard/Dashboard.vue";
import AdminPage from "./views/admin/AdminPage.vue";
import CompanyPage from "./views/company/CompanyPage.vue";
import CompanySearch from "./views/Search/CompanySearch.vue";
import Notices from "./views/notices/Notices.vue";
import HistoryList from "./views/history/HistoryList.vue";

import SideMenu from "./components/SideMenu.vue";
import AppHeader from "./components/AppHeader.vue";
import CompanyWorkspaceTabs from "./components/CompanyWorkspaceTabs.vue";
import CompanySearchPreview from "./components/common/CompanySearchPreview.vue";
import ReauthModal from "./components/ReauthModal.vue";
import CompanyTabSettings from "./components/CompanyTabSettings.vue";
import MessageModal from "./components/MessageModal.vue";

import "./styles/app.css";

// ========================================
// 型定義
// ========================================

type DashboardMenuAction = {
  toggleDashboardWidget: (
    id: string
  ) => void;

  addIframe: () => void;

  widgetMenuItems: {
    id: string;
    title: string;
    type: string;
    visible: boolean;
    displayMode: string;
  }[];
};

type CompanySearchAction = {
  toggleFilters: () => void;

  reloadSearchMasters:
    () => Promise<boolean>;
};

interface CompanySearchFilterState {
  open: boolean;
  pinned: boolean;
}

// ========================================
// 画面管理
// ========================================

const currentPage =
  ref<AppPage>("dashboard");

const pageTitle =
  ref("Dashboard");

const dashboardRef =
  ref<DashboardMenuAction | null>(null);

const dashboardWidgetMenuItems = computed(
  () => dashboardRef.value?.widgetMenuItems ?? []
);

const appHeaderRef = ref<{
  closeMenus: () => void;
} | null>(null);

// ========================================
// 会社検索
// ========================================

const companySearchRef =
  ref<CompanySearchAction | null>(null);

const companySearchFilterOpen =
  ref(false);

const companySearchFilterPinned =
  ref(false);

const companySearchVersion =
  ref(0);

watch(
  currentPage,
  (page, previousPage) => {
    if (
      page === "customers" &&
      previousPage !== "customers"
    ) {
      void companySearchRef.value
        ?.reloadSearchMasters();
    }
  },
  {
    flush: "post",
  }
);

// ========================================
// 顧客削除管理
// ========================================

const companyDeleting =
  ref(false);

const deleteTarget = ref<{
  id: string;
  name: string;
} | null>(null);

const deletedCompanyIds =
  ref<Set<string>>(new Set());

// ========================================
// ログアウト管理
// ========================================

const loggingOut =
  ref(false);

// ========================================
// 共通メッセージモーダル
// ========================================

const messageModalOpen =
  ref(false);

const messageModalType = ref<
  "info" |
  "warning" |
  "error" |
  "confirm"
>("info");

const messageModalTitle =
  ref("");

const messageModalMessage =
  ref("");

const messageModalDescription =
  ref("");

const messageModalConfirmText =
  ref("OK");

const messageModalDanger =
  ref(false);

const messageModalDetails = ref<
  {
    label: string;
    value: string | number;
  }[]
>([]);

const messageModalAction = ref<
  "none" |
  "close-company-tab" |
  "close-all-company-tabs" |
  "delete-company" |
  "logout"
>("none");

const closeCompanyTargetId =
  ref<string | null>(null);

const closeAllTargetIds =
  ref<string[]>([]);

const confirmedUnsavedIds =
  ref<string[]>([]);

// モーダルの操作対象を初期化

function resetMessageAction(): void {
  messageModalAction.value =
    "none";

  deleteTarget.value =
    null;

  closeCompanyTargetId.value =
    null;

  closeAllTargetIds.value =
    [];

  confirmedUnsavedIds.value =
    [];

  messageModalDanger.value =
    false;
}

// 共通エラー表示

function showErrorMessage(
  title: string,
  message: string
): void {
  resetMessageAction();

  messageModalType.value =
    "error";

  messageModalTitle.value =
    title;

  messageModalMessage.value =
    message;

  messageModalDescription.value =
    "";

  messageModalDetails.value =
    [];

  messageModalConfirmText.value =
    "OK";

  messageModalOpen.value =
    true;
}

// 会社詳細タブの上限超過

function showCompanyTabLimitMessage(
  information: CompanyTabLimitExceeded
): void {
  resetMessageAction();

  messageModalConfirmText.value =
    "OK";

  messageModalType.value =
    "warning";

  messageModalTitle.value =
    "会社詳細タブの上限超過";

  messageModalMessage.value =
    "会社詳細タブの上限を超えるため、追加できません。";

  messageModalDetails.value = [
    {
      label: "設定上限",
      value: `${information.limit} 件`,
    },
    {
      label: "現在開いているタブ",
      value: `${information.currentCount} 件`,
    },
    {
      label: "追加するタブ",
      value: `${information.requestedCount} 件`,
    },
    {
      label: "追加可能なタブ",
      value: `${information.remainingCount} 件`,
    },
  ];

  messageModalDescription.value =
    "不要なタブを閉じるか、設定から上限を変更してください。";

  messageModalOpen.value =
    true;
}

// ========================================
// 会社詳細タブ管理
// ========================================

const {
  companyTabs,
  activeCompanyTabId,
  companyTabStates,
  companyTabLimit,
  companyTabCount,
  activeCompanyTab,
  setCompanyTabLimit,
  addCompanyTab,
  addSelectedCompanyTabs,

  selectCompanyTab:
    selectManagedCompanyTab,

  setCompanyTabState,

  closeCompanyTab:
    closeManagedCompanyTab,

  closeAllCompanyTabs,
  resetCompanyTabs,
} = useCompanyTabs(
  showCompanyTabLimitMessage
);

const companyTabSettingsOpen =
  ref(false);

// ========================================
// 認証管理
// ========================================

const {
  currentUser,
  authStateReady,
  authUser,
  reauthModalOpen,
  handleLoginSuccess,
  handleLogout,
  handleReauthenticationSuccess,
} = useAppAuth({
  restoreAppState: () =>
    restoreAppState(),

  saveAppState: () =>
    saveAppState(),

  clearStateSaveTimer: () =>
    clearStateSaveTimer(),

  setAppStateRestoring: (value) => {
    setAppStateRestoring(value);
  },

  onAuthSignedOut: () => {
    companyTabSettingsOpen.value =
      false;

    messageModalOpen.value =
      false;

    resetMessageAction();

    deletedCompanyIds.value =
      new Set();

    resetCompanyTabs();

    companySearchFilterOpen.value =
      false;

    companySearchFilterPinned.value =
      false;
  },

  onBeforeLogout: () => {
    appHeaderRef.value?.closeMenus();

    companyTabSettingsOpen.value =
      false;

    messageModalOpen.value =
      false;

    resetMessageAction();
  },

  onLogoutSuccess: () => {
    currentPage.value =
      "dashboard";

    pageTitle.value =
      "Dashboard";

    resetCompanyTabs();

    companySearchFilterOpen.value =
      false;

    companySearchFilterPinned.value =
      false;

    deletedCompanyIds.value =
      new Set();
  },
});

// ========================================
// 画面設定の保存・復元
// ========================================

const {
  saveAppState,
  restoreAppState,
  scheduleStateSave,
  clearStateSaveTimer,
  setAppStateRestoring,
} = useAppState({
  currentUser,
  currentPage,
  pageTitle,
  companyTabs,
  activeCompanyTabId,
  companyTabStates,
  companyTabLimit,
  activeCompanyTab,
  setCompanyTabLimit,
});

// ========================================
// 会社情報の共通管理
// ========================================

const companyHeaderUserId = computed(
  () =>
    currentUser.value?.userId ??
    null
);

const {
  companyHeaderReady,
  companyHeaderFields,

  companyHeaderName,
  companyHeaderKana,
  companyHeaderPosition,
  companyHeaderRepresentative,
  companyHeaderMobile,

  companyHeaderError,
  companyDirty,
  companySaving,

  isCompanyDirty,
  isCompanySaving,

  unsavedCompanyTabs,
  savingCompanyTabs,

  companyContractAuto,

  softwareMaster,
  companyOptions,
  companyMastersReady,

  updateCompanyHeaderField,
  searchCompanyHeader,
  saveCompanyHeader,
} = useCompanyHeader({
  currentPage,
  activeCompanyTabId,
  pageTitle,
  companyTabs,
  userId: companyHeaderUserId,
});

const companyBusy = computed(
  () =>
    companySaving.value ||
    companyDeleting.value ||
    loggingOut.value
);

// 会社情報の取得・保存エラー

watch(
  companyHeaderError,
  (message) => {
    if (!message) {
      return;
    }

    showErrorMessage(
      "会社情報",
      message
    );
  }
);

// ========================================
// ブラウザ更新・終了時の未保存確認
// ========================================

const browserLeaveWarningRequired =
  computed(
    () =>
      currentUser.value !== null &&
      (
        unsavedCompanyTabs.value.length > 0 ||
        savingCompanyTabs.value.length > 0 ||
        companyDeleting.value
      )
  );

function handleBeforeUnload(
  event: BeforeUnloadEvent
): void {
  if (!browserLeaveWarningRequired.value) {
    return;
  }

  event.preventDefault();

  event.returnValue = "";
}

// 未保存の変更がある場合だけ監視する

watch(
  browserLeaveWarningRequired,
  (required) => {
    if (required) {
      window.addEventListener(
        "beforeunload",
        handleBeforeUnload
      );

    } else {
      window.removeEventListener(
        "beforeunload",
        handleBeforeUnload
      );
    }
  },
  {
    immediate: true,
    flush: "sync",
  }
);

onBeforeUnmount(() => {
  window.removeEventListener(
    "beforeunload",
    handleBeforeUnload
  );
});

// ========================================
// 会社詳細画面の編集処理
// ========================================

// 現在表示している会社か確認

function isActiveCompany(
  companyId: string
): boolean {
  return (
    currentPage.value === "sales" &&
    activeCompanyTabId.value ===
      companyId
  );
}

// 基本情報内の項目変更

function handleCompanyFieldChange(
  companyId: string,
  field: CompanyHeaderField,
  value: string
): void {
  if (
    !isActiveCompany(companyId) ||
    !companyHeaderReady.value ||
    companyBusy.value
  ) {
    return;
  }

  updateCompanyHeaderField(
    field,
    value
  );
}

// ヘッダー内の項目変更

function handleHeaderFieldChange(
  field: CompanyHeaderField,
  value: string
): void {
  const companyId =
    activeCompanyTabId.value;

  if (!companyId) {
    return;
  }

  handleCompanyFieldChange(
    companyId,
    field,
    value
  );
}

// 会社情報の保存

async function handleSaveCompany():
  Promise<void> {
  if (companyBusy.value) {
    return;
  }

  const result =
    await saveCompanyHeader();

  if (!result) {
    return;
  }

  // 保存された会社のタブ名称を更新

  const tab = companyTabs.value.find(
    (item) =>
      item.id === result.companyId
  );

  if (tab) {
    tab.name = result.name;
  }

  // 現在表示中の会社タイトルを更新

  if (
    currentPage.value === "sales" &&
    activeCompanyTabId.value ===
      result.companyId
  ) {
    pageTitle.value =
      result.name;
  }

  scheduleStateSave();
}

// ========================================
// 顧客削除
// ========================================

// 削除確認

function confirmDeleteCompany(
  companyId: string
): void {
  if (
    !currentUser.value ||
    !isActiveCompany(companyId) ||
    !companyHeaderReady.value ||
    companyBusy.value ||
    messageModalOpen.value
  ) {
    return;
  }

  const tab = companyTabs.value.find(
    (item) =>
      item.id === companyId
  );

  if (!tab) {
    return;
  }

  resetMessageAction();

  deleteTarget.value = {
    id: tab.id,
    name: tab.name,
  };

  messageModalType.value =
    "confirm";

  messageModalDanger.value =
    true;

  messageModalTitle.value =
    "顧客削除";

  messageModalMessage.value =
    `${tab.name} を削除しますか？`;

  messageModalDetails.value = [];

  messageModalDescription.value =
    companyDirty.value
      ? "未保存の変更は破棄されます。顧客は検索一覧から除外されますが、訪問履歴・納品情報などは保持されます。"
      : "顧客は検索一覧から除外されますが、訪問履歴・納品情報などは保持されます。";

  messageModalConfirmText.value =
    "削除する";

  messageModalAction.value =
    "delete-company";

  messageModalOpen.value =
    true;
}

// 削除実行

async function executeDeleteCompany(
  target: {
    id: string;
    name: string;
  }
): Promise<void> {
  if (
    !currentUser.value ||
    companyBusy.value ||
    isCompanySaving(target.id)
  ) {
    return;
  }

  const userId =
    currentUser.value.userId;

  if (
    !companyTabs.value.some(
      (tab) => tab.id === target.id
    )
  ) {
    return;
  }

  companyDeleting.value =
    true;

  try {
    const result =
      await deleteCompany<{
        success: boolean;
        companyId: string;
      }>(target.id);

    if (!result.success) {
      throw new Error(
        "顧客を削除できませんでした。"
      );
    }

    // ログインユーザー変更後は反映しない

    if (
      currentUser.value?.userId !==
      userId
    ) {
      return;
    }

    deletedCompanyIds.value.add(
      target.id
    );

    // 削除確認済みのため直接閉じる

    executeCloseCompanyTab(
      target.id
    );

    // 会社検索画面に戻る

    selectCompanySearchTab();

    // 検索一覧を再取得するため再生成

    companySearchVersion.value++;

    await nextTick();

    scheduleStateSave();

  } catch (error) {
    if (
      currentUser.value?.userId !==
      userId
    ) {
      return;
    }

    console.error(
      "Company delete error:",
      error
    );

    showErrorMessage(
      "顧客削除",
      error instanceof Error
        ? error.message
        : "顧客を削除できませんでした。"
    );

  } finally {
    companyDeleting.value =
      false;
  }
}

// 所在地情報の削除ボタンから呼び出す

provide(
  "confirmDeleteActiveCompany",
  () => {
    const companyId =
      activeCompanyTabId.value;

    if (companyId) {
      confirmDeleteCompany(
        companyId
      );
    }
  }
);

// ========================================
// サイドメニュー
// ========================================

function openMenuPage(
  page: string
): void {
  if (
    loggingOut.value ||
    !(page in pageTitles)
  ) {
    return;
  }

  const selectedPage =
    page as AppPage;

  currentPage.value =
    selectedPage;

  if (selectedPage === "sales") {
    pageTitle.value =
      activeCompanyTab.value?.name ??
      pageTitles.sales;
  } else {
    pageTitle.value =
      pageTitles[selectedPage];
  }

  appHeaderRef.value?.closeMenus();
}

// ========================================
// 会社検索画面
// ========================================

function selectCompanySearchTab(): void {
  currentPage.value =
    "customers";

  pageTitle.value =
    pageTitles.customers;
}

// 詳細検索の表示切替

function toggleCompanySearchFilters(): void {
  if (
    companySearchFilterPinned.value
  ) {
    return;
  }

  companySearchRef.value
    ?.toggleFilters();
}

// 詳細検索の表示状態

function handleCompanySearchFilterState(
  state: CompanySearchFilterState
): void {
  companySearchFilterOpen.value =
    state.open;

  companySearchFilterPinned.value =
    state.pinned;
}

// ========================================
// 会社詳細タブ操作
// ========================================

// 会社詳細タブを開く

function openCompanyTab(
  company: OpenCompanyPayload
): void {
  if (
    loggingOut.value ||
    deletedCompanyIds.value.has(
      company.id
    )
  ) {
    return;
  }

  const tab =
    addCompanyTab(company);

  if (!tab) {
    return;
  }

  selectCompanyTab(tab.id);
}

// 選択された会社をまとめて開く

function openSelectedCompanyTabs(
  companies: OpenCompanyPayload[]
): void {
  if (loggingOut.value) {
    return;
  }

  const availableCompanies =
    companies.filter(
      (company) =>
        !deletedCompanyIds.value.has(
          company.id
        )
    );

  const success =
    addSelectedCompanyTabs(
      availableCompanies
    );

  if (!success) {
    return;
  }

  selectCompanySearchTab();
}

// 会社詳細タブの選択

function selectCompanyTab(
  companyId: string
): void {
  if (loggingOut.value) {
    return;
  }

  const tab =
    selectManagedCompanyTab(
      companyId
    );

  if (!tab) {
    return;
  }

  currentPage.value =
    "sales";

  pageTitle.value =
    tab.name;
}

// 会社詳細の内部タブ変更

function handleCompanyTabChange(
  companyId: string,
  tabId: CompanyTab
): void {
  if (loggingOut.value) {
    return;
  }

  setCompanyTabState(
    companyId,
    tabId
  );
}


// ========================================
// 会社詳細タブの個別クローズ
// ========================================

// タブを閉じる前の確認

function closeCompanyTab(
  companyId: string
): void {
  if (
    companyDeleting.value ||
    loggingOut.value ||
    messageModalOpen.value
  ) {
    return;
  }

  const tab =
    companyTabs.value.find(
      (item) => item.id === companyId
    );

  if (!tab) {
    return;
  }

  // 保存処理中は閉じない

  if (isCompanySaving(companyId)) {
    showErrorMessage(
      "会社情報の保存中",
      `${tab.name} の保存が完了してから閉じてください。`
    );

    return;
  }

  // 未保存の変更がなければ直接閉じる

  if (!isCompanyDirty(companyId)) {
    executeCloseCompanyTab(
      companyId
    );

    return;
  }

  // 未保存の変更がある場合

  resetMessageAction();

  closeCompanyTargetId.value =
    companyId;

  messageModalType.value =
    "confirm";

  messageModalDanger.value =
    true;

  messageModalTitle.value =
    "未保存の変更があります";

  messageModalMessage.value =
    `${tab.name} の変更内容が保存されていません。`;

  messageModalDetails.value =
    [];

  messageModalDescription.value =
    "保存せずに閉じてもよろしいですか？";

  messageModalConfirmText.value =
    "保存せず閉じる";

  messageModalAction.value =
    "close-company-tab";

  messageModalOpen.value =
    true;
}

// タブを閉じる処理

function executeCloseCompanyTab(
  companyId: string
): void {
  if (isCompanySaving(companyId)) {
    return;
  }

  const result =
    closeManagedCompanyTab(
      companyId
    );

  if (!result) {
    return;
  }

  if (
    result.wasActive &&
    currentPage.value === "sales"
  ) {
    if (result.nextTab) {
      currentPage.value =
        "sales";

      pageTitle.value =
        result.nextTab.name;

    } else {
      selectCompanySearchTab();
    }
  }

  scheduleStateSave();
}

// ========================================
// 会社詳細タブ一括クローズ
// ========================================

function confirmCloseAllCompanyTabs(): void {
  if (
    companyTabCount.value === 0 ||
    companyDeleting.value ||
    loggingOut.value ||
    messageModalOpen.value
  ) {
    return;
  }

  // 保存処理中の会社がある場合

  if (savingCompanyTabs.value.length > 0) {
    showErrorMessage(
      "会社情報の保存中",
      "保存処理中の会社があります。保存が完了してから閉じてください。"
    );

    return;
  }

  resetMessageAction();

  closeAllTargetIds.value =
    companyTabs.value.map(
      (tab) => tab.id
    );

  const unsaved =
    unsavedCompanyTabs.value;

  confirmedUnsavedIds.value =
    unsaved.map(
      (tab) => tab.id
    );

  messageModalType.value =
    "confirm";

  // 未保存の会社がある場合

  if (unsaved.length > 0) {
    messageModalDanger.value =
      true;

    messageModalTitle.value =
      "未保存の変更があります";

    messageModalMessage.value =
      `${unsaved.length} 件の会社の変更内容が保存されていません。`;

    messageModalDetails.value =
      unsaved.map((tab) => ({
        label: tab.name,
        value: "未保存",
      }));

    messageModalDescription.value =
      "保存せずにすべての会社詳細タブを閉じてもよろしいですか？";

    messageModalConfirmText.value =
      "保存せずすべて閉じる";

  } else {
    messageModalDanger.value =
      false;

    messageModalTitle.value =
      "会社詳細タブをすべて閉じる";

    messageModalMessage.value =
      `開いている ${companyTabCount.value} 件の会社詳細タブをすべて閉じますか？`;

    messageModalDetails.value =
      [];

    messageModalDescription.value =
      "検索一覧・検索条件・タブ上限設定は維持されます。";

    messageModalConfirmText.value =
      "すべて閉じる";
  }

  messageModalAction.value =
    "close-all-company-tabs";

  messageModalOpen.value =
    true;
}

// ========================================
// ログアウト時の未保存確認
// ========================================

function confirmLogout(): void {
  if (
    !currentUser.value ||
    loggingOut.value ||
    messageModalOpen.value
  ) {
    return;
  }

  appHeaderRef.value?.closeMenus();

  if (
    companyDeleting.value ||
    savingCompanyTabs.value.length > 0
  ) {
    showErrorMessage(
      "会社情報の処理中",
      "保存・削除処理が完了してからログアウトしてください。"
    );

    return;
  }

  const unsaved =
    unsavedCompanyTabs.value;

  // 未保存の変更がなければ通常ログアウト

  if (unsaved.length === 0) {
    void executeLogout();

    return;
  }

  resetMessageAction();

  confirmedUnsavedIds.value =
    unsaved.map(
      (tab) => tab.id
    );

  messageModalType.value =
    "confirm";

  messageModalDanger.value =
    true;

  messageModalTitle.value =
    "未保存の変更があります";

  messageModalMessage.value =
    `${unsaved.length} 件の会社の変更内容が保存されていません。`;

  messageModalDetails.value =
    unsaved.map((tab) => ({
      label: tab.name,
      value: "未保存",
    }));

  messageModalDescription.value =
    "保存せずにログアウトしてもよろしいですか？";

  messageModalConfirmText.value =
    "保存せずログアウト";

  messageModalAction.value =
    "logout";

  messageModalOpen.value =
    true;
}

// ログアウト実行

async function executeLogout():
  Promise<void> {
  if (
    !currentUser.value ||
    loggingOut.value ||
    companyDeleting.value ||
    savingCompanyTabs.value.length > 0
  ) {
    return;
  }

  loggingOut.value =
    true;

  try {
    // 既存のログアウト処理を使用

    await handleLogout();

  } finally {
    loggingOut.value =
      false;
  }
}

// 確認後に新たな未保存会社が発生したか

function hasNewUnsavedCompanies(
  confirmedIds: string[]
): boolean {
  const confirmed =
    new Set(confirmedIds);

  return unsavedCompanyTabs.value.some(
    (tab) =>
      !confirmed.has(tab.id)
  );
}

// ========================================
// 共通メッセージモーダル
// ========================================

// 確定

function handleMessageModalConfirm(): void {
  const action =
    messageModalAction.value;

  const target =
    deleteTarget.value;

  const closeTargetId =
    closeCompanyTargetId.value;

  const allTargetIds =
    [...closeAllTargetIds.value];

  const unsavedIds =
    [...confirmedUnsavedIds.value];

  resetMessageAction();

  messageModalOpen.value =
    false;

  // 個別タブを閉じる

  if (
    action === "close-company-tab" &&
    closeTargetId
  ) {
    if (
      companyDeleting.value ||
      loggingOut.value ||
      isCompanySaving(closeTargetId)
    ) {
      showErrorMessage(
        "会社情報の処理中",
        "処理が完了してから閉じてください。"
      );

      return;
    }

    executeCloseCompanyTab(
      closeTargetId
    );

    return;
  }

  // すべての会社詳細タブを閉じる

  if (
    action === "close-all-company-tabs"
  ) {
    if (
      companyDeleting.value ||
      loggingOut.value ||
      savingCompanyTabs.value.length > 0
    ) {
      showErrorMessage(
        "会社情報の処理中",
        "処理が完了してから閉じてください。"
      );

      return;
    }

    // 確認後に対象会社が変わった場合は再確認

    const currentIds =
      companyTabs.value.map(
        (tab) => tab.id
      );

    const confirmedIds =
      new Set(allTargetIds);

    if (
      currentIds.length !== allTargetIds.length ||
      currentIds.some(
        (id) => !confirmedIds.has(id)
      ) ||
      hasNewUnsavedCompanies(unsavedIds)
    ) {
      confirmCloseAllCompanyTabs();

      return;
    }

    closeAllCompanyTabs();

    selectCompanySearchTab();

    scheduleStateSave();

    return;
  }

  // 顧客削除

  if (
    action === "delete-company" &&
    target
  ) {
    void executeDeleteCompany(
      target
    );

    return;
  }

  // ログアウト

  if (action === "logout") {
    if (
      companyDeleting.value ||
      savingCompanyTabs.value.length > 0
    ) {
      showErrorMessage(
        "会社情報の処理中",
        "処理が完了してからログアウトしてください。"
      );

      return;
    }

    if (
      hasNewUnsavedCompanies(
        unsavedIds
      )
    ) {
      confirmLogout();

      return;
    }

    void executeLogout();
  }
}

// キャンセル

function handleMessageModalCancel(): void {
  resetMessageAction();

  messageModalOpen.value =
    false;
}

// ========================================
// 会社詳細タブ設定
// ========================================

function openCompanyTabSettings(): void {
  appHeaderRef.value?.closeMenus();

  companyTabSettingsOpen.value =
    true;
}

// 会社詳細タブの上限保存

function saveCompanyTabLimit(
  value: number
): void {
  if (!setCompanyTabLimit(value)) {
    return;
  }

  scheduleStateSave();
}

// ========================================
// 管理者用画面
// ========================================

function openAdminPage(): void {
  if (
    loggingOut.value ||
    currentUser.value?.role !==
      "admin"
  ) {
    return;
  }

  currentPage.value =
    "admin";

  pageTitle.value =
    pageTitles.admin;

  appHeaderRef.value?.closeMenus();
}

// ========================================
// Dashboard操作
// ========================================

// Dashboardウィジェットの表示切替

function toggleDashboardWidget(
  id: string
): void {
  dashboardRef.value
    ?.toggleDashboardWidget(id);
}

// iframeウィジェット追加

function addDashboardIframe(): void {
  dashboardRef.value?.addIframe();

  appHeaderRef.value?.closeMenus();
}
</script>

<template>
  <!-- 認証確認中 -->

  <div
    v-if="!authStateReady"
    class="app-auth-loading"
  >
    認証状態を確認しています...
  </div>

  <!-- ログイン画面 -->

  <LoginView
    v-if="authStateReady"
    v-show="!authUser"
    @login-success="handleLoginSuccess"
  />

  <!-- ログイン情報確認中 -->

  <div
    v-if="
      authStateReady &&
      authUser &&
      !currentUser
    "
    class="app-auth-loading"
  >
    ログイン情報を確認しています...
  </div>

  <!-- アプリ本体 -->

  <div
    v-if="currentUser"
    class="app-container"
    :inert="loggingOut"
  >
    <!-- サイドメニュー -->

    <SideMenu
      :current-page="currentPage"
      @select="openMenuPage"
    />

    <div class="app-main">

      <!-- アプリヘッダー -->

      <AppHeader
        ref="appHeaderRef"

        :current-page="currentPage"
        :page-title="pageTitle"

        :user-name="currentUser.userName"
        :user-role="currentUser.role"

        :company-name="companyHeaderName"
        :company-kana="companyHeaderKana"
        :company-position="companyHeaderPosition"
        :company-representative="companyHeaderRepresentative"
        :company-mobile="companyHeaderMobile"

        :position-options="
          companyOptions.rep_position
        "

        :company-masters-ready="
          companyMastersReady
        "

        :company-ready="companyHeaderReady"
        :company-dirty="companyDirty"
        :company-saving="companyBusy"

        :search-filter-open="companySearchFilterOpen"
        :search-filter-pinned="companySearchFilterPinned"

        :dashboard-widgets="dashboardWidgetMenuItems"

        @update-company-field="handleHeaderFieldChange"
        @search-company="searchCompanyHeader"
        @save-company="handleSaveCompany"

        @toggle-search-filters="toggleCompanySearchFilters"
        @toggle-dashboard-widget="toggleDashboardWidget"
        @add-dashboard-iframe="addDashboardIframe"

        @open-admin="openAdminPage"
        @open-company-tab-settings="openCompanyTabSettings"
        @logout="confirmLogout"
      />

      <!-- 詳細検索パネルの表示先 -->

      <div
        v-show="currentPage === 'customers'"
        id="company-search-filter-host"
      ></div>

      <!-- 会社検索・会社詳細タブ -->

      <CompanyWorkspaceTabs
        :current-page="currentPage"
        :company-tabs="companyTabs"
        :active-company-tab-id="activeCompanyTabId"

        @select-search="selectCompanySearchTab"
        @select-company="selectCompanyTab"
        @close-company="closeCompanyTab"
        @close-all="confirmCloseAllCompanyTabs"
      />

      <!-- メイン画面 -->

      <div class="app-body">

        <!-- Dashboard -->

        <Dashboard
          v-if="currentPage === 'dashboard'"
          ref="dashboardRef"

          :user-id="currentUser.userId"
          :user-name="currentUser.userName"
          :branch="currentUser.branch"

          @open-company-search="selectCompanySearchTab"
          @open-notices="openMenuPage('notices')"
          @open-history="openMenuPage('contracts')"
        >
          <template #company-search-preview>
            <CompanySearchPreview />
          </template>
        </Dashboard>

        <!-- 管理者用 -->

        <AdminPage
          v-else-if="
            currentPage === 'admin' &&
            currentUser.role === 'admin'
          "
        />

        <!-- 会社検索 -->

        <CompanySearch
          :key="companySearchVersion"

          ref="companySearchRef"

          v-show="currentPage === 'customers'"

          :user-email="currentUser.email"

          @open-company="openCompanyTab"
          @open-selected-companies="openSelectedCompanyTabs"
          @filter-state-change="handleCompanySearchFilterState"
        />

        <!-- 会社詳細 -->

        <CompanyPage
          v-for="tab in companyTabs"
          :key="tab.id"

          v-show="
            isActiveCompany(tab.id)
          "

          :initial-company-id="tab.id"

          :active-tab="
            companyTabStates[tab.id] ??
            'basic'
          "

          :company-fields="
            isActiveCompany(tab.id)
              ? companyHeaderFields
              : null
          "

          :company-options="
            companyOptions
          "

          :software-master="
            softwareMaster
          "

          :company-contract-auto="
            isActiveCompany(tab.id) &&
            companyContractAuto
          "

          :company-disabled="
            !isActiveCompany(tab.id) ||
            !companyHeaderReady ||
            companyBusy
          "

          @update-company-field="
            (field, value) =>
              handleCompanyFieldChange(
                tab.id,
                field,
                value
              )
          "

          @update:active-tab="
            handleCompanyTabChange(
              tab.id,
              $event
            )
          "
        />

        <!-- 履歴・対応一覧 -->

        <HistoryList
          :key="currentUser.userId"
          v-show="currentPage === 'contracts'"
          :active="currentPage === 'contracts'"
          :user-id="currentUser.userId"
          :user-name="currentUser.userName"
          :branch="currentUser.branch"
          @open-company="openCompanyTab"
        />

        <!-- お知らせ画面 -->

        <Notices
          v-if="currentPage === 'notices'"
          :branch="currentUser.branch"
        />

        <!-- 準備中画面 -->

        <main
          v-if="
            currentPage !== 'dashboard' &&
            currentPage !== 'admin' &&
            currentPage !== 'customers' &&
            currentPage !== 'sales' &&
            currentPage !== 'notices' &&
            currentPage !== 'contracts'
          "
          class="page-placeholder"
        >
          <h2>
            {{ pageTitle }}
          </h2>

          <p>
            この画面は準備中です。
          </p>
        </main>

      </div>
    </div>
  </div>

  <!-- 会社詳細タブ設定画面 -->

  <CompanyTabSettings
    v-if="currentUser"

    v-model="companyTabSettingsOpen"

    :limit="companyTabLimit"
    :current-count="companyTabCount"

    @save="saveCompanyTabLimit"
  />

  <!-- 共通メッセージモーダル -->

  <MessageModal
    v-if="currentUser"

    v-model="messageModalOpen"

    :type="messageModalType"
    :title="messageModalTitle"
    :message="messageModalMessage"
    :details="messageModalDetails"
    :description="messageModalDescription"
    :confirm-text="messageModalConfirmText"
    :danger="messageModalDanger"

    @confirm="handleMessageModalConfirm"
    @cancel="handleMessageModalCancel"
  />

  <!-- 再認証モーダル -->

  <ReauthModal
    v-if="currentUser"

    v-model="reauthModalOpen"

    :email="currentUser.email"

    @success="handleReauthenticationSuccess"
  />
</template>
