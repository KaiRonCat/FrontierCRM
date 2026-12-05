<script setup lang="ts">
import {
  ref,
  computed,
  onMounted,
  onBeforeUnmount,
  watch,
} from "vue";

// Lucideアイコン
import {
  EllipsisVertical, // 縦3点メニュー
  Settings,         // 設定（歯車）
} from "@lucide/vue";

import { auth, db } from "./firebase";
import {
  onAuthStateChanged,
  signOut,
  type User,
} from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";

import { getCompany } from "./data/adminApi";

import LoginView from "./views/login/LoginView.vue";
import Dashboard from "./views/dashboard/Dashboard.vue";
import AdminPage from "./views/admin/AdminPage.vue";
import CompanyPage from "./views/company/CompanyPage.vue";
import CompanySearch from "./views/Search/CompanySearch.vue";
import SideMenu from "./components/SideMenu.vue";
import ReauthModal from "./components/ReauthModal.vue";
import "./styles/app.css";

interface LoginUser {
  userId: string;
  userName: string;
  nameShort: string;
  branch: string;
  email: string;
  role: string;
}

type AppPage =
  | "dashboard" | "admin" | "customers" | "sales"
  | "contracts" | "products" | "maintenance"
  | "schedule" | "todo" | "notices" | "shared";

type CompanyTab =
  | "basic"
  | "contacts"
  | "deliveries"
  | "legacy"
  | "visits";

type DashboardMenuAction = {
  toggleDashboardWidget: (id: string) => void;
  addIframe: () => void;
};

interface CompanyWorkspaceTab {
  id: string;
  name: string;
}

interface OpenCompanyPayload {
  id: string;
  name: string;
}

interface SavedAppState {
  currentPage: AppPage;
  pageTitle: string;
  companyTabs: CompanyWorkspaceTab[];
  activeCompanyTabId: string | null;
  companyTabStates: Record<string, CompanyTab>;
}

interface CompanyHeaderResponse {
  company: Record<string, unknown>;
  contacts: {
    name?: string;
    role?: string;
    mobile?: string | null;
  }[];
}

const currentUser = ref<LoginUser | null>(null);
const authStateReady = ref(false);
const authUser = ref<User | null>(null);
let unsubscribeAuthState: (() => void) | null = null;

const settingsMenuOpen = ref(false);
const dashboardMenuOpen = ref(false);
const currentPage = ref<AppPage>("dashboard");
const pageTitle = ref("Dashboard");

const dashboardRef = ref<DashboardMenuAction | null>(null);
const dashboardMenuAreaRef = ref<HTMLElement | null>(null);

const companyTabs = ref<CompanyWorkspaceTab[]>([]);
const activeCompanyTabId = ref<string | null>(null);

// 上部の会社情報
const companyHeader = ref<CompanyHeaderResponse | null>(null);

const companyHeaderName = computed(
  () => companyHeader.value?.company.name ?? pageTitle.value
);

const companyHeaderKana = computed(
  () => companyHeader.value?.company.kana ?? ""
);

const companyHeaderRepresentative = computed(
  () => companyHeader.value?.company.rep_name ?? ""
);

const companyHeaderMobile = computed(
  () =>
    companyHeader.value?.contacts.find(
      (contact) => contact.role === "代表者"
    )?.mobile ?? ""
);

// 選択中の会社情報を取得
watch(
  [currentPage, activeCompanyTabId],
  async ([page, companyId], _, onCleanup) => {
    companyHeader.value = null;

    if (page !== "sales" || !companyId) return;

    let cancelled = false;

    onCleanup(() => {
      cancelled = true;
    });

    try {
      const response =
        await getCompany<CompanyHeaderResponse>(companyId);

      if (!cancelled) {
        companyHeader.value = response;
      }
    } catch (error) {
      if (!cancelled) {
        console.error("会社ヘッダー取得エラー:", error);
      }
    }
  },
  { immediate: true }
);

// 会社ごとに最後に選択した詳細画面を保持
const companyTabStates = ref<Record<string, CompanyTab>>({});

const reauthModalOpen = ref(false);

const pageTitles: Record<AppPage, string> = {
  dashboard: "Dashboard",
  admin: "管理者用",
  customers: "検索一覧",
  sales: "営業管理",
  contracts: "契約管理",
  products: "製品管理",
  maintenance: "保守管理",
  schedule: "スケジュール",
  todo: "ToDo",
  notices: "お知らせ",
  shared: "共有情報",
};

let stateSaveTimer: ReturnType<typeof setTimeout> | null = null;

function isCompanyTab(value: unknown): value is CompanyTab {
  return (
    value === "basic" ||
    value === "contacts" ||
    value === "deliveries" ||
    value === "legacy" ||
    value === "visits"
  );
}

function stateStorageKey(): string {
  return `frontier-app-state-${currentUser.value?.userId ?? ""}`;
}

function getAppState(): SavedAppState {
  return {
    currentPage: currentPage.value,
    pageTitle: pageTitle.value,
    companyTabs: companyTabs.value.map((tab) => ({ ...tab })),
    activeCompanyTabId: activeCompanyTabId.value,
    companyTabStates: { ...companyTabStates.value },
  };
}

async function saveAppState(): Promise<void> {
  if (!currentUser.value) return;

  const state = getAppState();

  try {
    localStorage.setItem(stateStorageKey(), JSON.stringify(state));

    await setDoc(
      doc(db, "user_settings", currentUser.value.userId),
      {
        last_page: state.currentPage,
        last_page_title: state.pageTitle,
        last_tabs: state.companyTabs,
        active_tab_id: state.activeCompanyTabId,
        company_tab_states: state.companyTabStates,
        updated_at: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    console.error("画面設定保存エラー:", error);
  }
}

async function restoreAppState(): Promise<void> {
  if (!currentUser.value) return;

  let saved: Partial<SavedAppState> = {};

  try {
    const snapshot = await getDoc(
      doc(db, "user_settings", currentUser.value.userId)
    );

    if (snapshot.exists()) {
      const data = snapshot.data();

      saved = {
        currentPage: data.last_page,
        pageTitle: data.last_page_title,
        companyTabs: data.last_tabs,
        activeCompanyTabId: data.active_tab_id,
        companyTabStates: data.company_tab_states,
      };
    } else {
      const local = localStorage.getItem(stateStorageKey());
      if (local) saved = JSON.parse(local) as SavedAppState;
    }
  } catch (error) {
    console.error("画面設定復元エラー:", error);

    try {
      const local = localStorage.getItem(stateStorageKey());
      if (local) saved = JSON.parse(local) as SavedAppState;
    } catch {
      saved = {};
    }
  }

  const validPages: AppPage[] = [
    "dashboard", "admin", "customers", "sales", "contracts",
    "products", "maintenance", "schedule", "todo", "notices", "shared",
  ];

  const restoredPage = validPages.includes(saved.currentPage as AppPage)
    ? saved.currentPage as AppPage
    : "dashboard";

  const restoredTabs = Array.isArray(saved.companyTabs)
    ? saved.companyTabs.filter(
        (tab): tab is CompanyWorkspaceTab =>
          !!tab &&
          typeof tab.id === "string" &&
          typeof tab.name === "string"
      )
    : [];

  const restoredTabStates: Record<string, CompanyTab> = {};

  if (
    saved.companyTabStates &&
    typeof saved.companyTabStates === "object" &&
    !Array.isArray(saved.companyTabStates)
  ) {
    for (const [companyId, tabId] of Object.entries(saved.companyTabStates)) {
      if (isCompanyTab(tabId)) {
        restoredTabStates[companyId] = tabId;
      }
    }
  }

  companyTabs.value = restoredTabs;
  companyTabStates.value = restoredTabStates;

  activeCompanyTabId.value =
    restoredTabs.some((tab) => tab.id === saved.activeCompanyTabId)
      ? saved.activeCompanyTabId ?? null
      : restoredTabs[0]?.id ?? null;

  if (restoredPage === "sales" && !activeCompanyTabId.value) {
    currentPage.value = "customers";
  } else if (restoredPage === "admin" && currentUser.value.role !== "admin") {
    currentPage.value = "dashboard";
  } else {
    currentPage.value = restoredPage;
  }

  const activeTab = companyTabs.value.find(
    (tab) => tab.id === activeCompanyTabId.value
  );

  pageTitle.value =
    currentPage.value === "sales"
      ? activeTab?.name ?? pageTitles.sales
      : pageTitles[currentPage.value];
}

function scheduleStateSave(): void {
  if (!currentUser.value) return;

  if (stateSaveTimer) clearTimeout(stateSaveTimer);

  stateSaveTimer = setTimeout(() => {
    void saveAppState();
  }, 500);
}

watch(
  [currentPage, pageTitle, companyTabs, activeCompanyTabId, companyTabStates],
  scheduleStateSave,
  { deep: true }
);

function handleDocumentClick(event: MouseEvent): void {
  const target = event.target;

  if (
    target instanceof Node &&
    !dashboardMenuAreaRef.value?.contains(target)
  ) {
    dashboardMenuOpen.value = false;
  }
}

function handleReauthenticationRequired(): void {
  if (currentUser.value && auth.currentUser) {
    reauthModalOpen.value = true;
  }
}

function handleReauthenticationSuccess(): void {
  reauthModalOpen.value = false;
}

onMounted(() => {
  document.addEventListener("click", handleDocumentClick);

  window.addEventListener(
    "frontier:reauth-required",
    handleReauthenticationRequired
  );

  unsubscribeAuthState = onAuthStateChanged(auth, (user) => {
    authUser.value = user;
    authStateReady.value = true;

    if (!user) {
      currentUser.value = null;
      reauthModalOpen.value = false;
      companyTabs.value = [];
      activeCompanyTabId.value = null;
      companyTabStates.value = {};
    }
  });
});

onBeforeUnmount(() => {
  document.removeEventListener("click", handleDocumentClick);
  window.removeEventListener(
    "frontier:reauth-required",
    handleReauthenticationRequired
  );
  unsubscribeAuthState?.();

  if (stateSaveTimer) clearTimeout(stateSaveTimer);
});

async function handleLoginSuccess(user: LoginUser): Promise<void> {
  currentUser.value = user;
  await restoreAppState();
}

function openMenuPage(page: string): void {
  if (!(page in pageTitles)) return;

  const selectedPage = page as AppPage;
  currentPage.value = selectedPage;

  if (selectedPage === "sales") {
    const activeTab = companyTabs.value.find(
      (tab) => tab.id === activeCompanyTabId.value
    );
    pageTitle.value = activeTab?.name ?? pageTitles.sales;
  } else {
    pageTitle.value = pageTitles[selectedPage];
  }

  settingsMenuOpen.value = false;
  dashboardMenuOpen.value = false;
}

function selectCompanySearchTab(): void {
  currentPage.value = "customers";
  pageTitle.value = pageTitles.customers;
}

function openCompanyTab(company: OpenCompanyPayload): void {
  if (!company?.id) return;

  let tab = companyTabs.value.find((item) => item.id === company.id);

  if (!tab) {
    tab = {
      id: company.id,
      name: company.name || "会社詳細",
    };
    companyTabs.value.push(tab);
  }

  // 新規会社の初期表示タブは基本情報
  if (!companyTabStates.value[company.id]) {
    companyTabStates.value[company.id] = "basic";
  }

  activeCompanyTabId.value = tab.id;
  currentPage.value = "sales";
  pageTitle.value = tab.name;
}

function selectCompanyTab(companyId: string): void {
  const tab = companyTabs.value.find((item) => item.id === companyId);
  if (!tab) return;

  activeCompanyTabId.value = tab.id;
  currentPage.value = "sales";
  pageTitle.value = tab.name;
}

// CompanyPageから会社ごとの選択タブ変更を受け取る
function handleCompanyTabChange(
  companyId: string,
  tabId: CompanyTab
): void {
  if (!companyTabs.value.some((tab) => tab.id === companyId)) return;

  companyTabStates.value[companyId] = tabId;
}

function closeCompanyTab(companyId: string): void {
  const index = companyTabs.value.findIndex(
    (tab) => tab.id === companyId
  );
  if (index === -1) return;

  const wasActive = activeCompanyTabId.value === companyId;
  companyTabs.value.splice(index, 1);

  // 閉じた会社の画面状態も削除
  delete companyTabStates.value[companyId];

  if (!wasActive) return;

  if (companyTabs.value.length > 0) {
    const nextTab =
      companyTabs.value[Math.min(index, companyTabs.value.length - 1)];

    activeCompanyTabId.value = nextTab.id;
    currentPage.value = "sales";
    pageTitle.value = nextTab.name;
  } else {
    activeCompanyTabId.value = null;
    currentPage.value = "customers";
    pageTitle.value = pageTitles.customers;
  }
}

function openAdminPage(): void {
  if (currentUser.value?.role !== "admin") return;

  currentPage.value = "admin";
  pageTitle.value = pageTitles.admin;
  settingsMenuOpen.value = false;
  dashboardMenuOpen.value = false;
}

function toggleDashboardWidget(id: string): void {
  dashboardRef.value?.toggleDashboardWidget(id);
  dashboardMenuOpen.value = false;
}

function addDashboardIframe(): void {
  dashboardRef.value?.addIframe();
  dashboardMenuOpen.value = false;
}

async function handleLogout(): Promise<void> {
  if (!currentUser.value) return;

  settingsMenuOpen.value = false;
  dashboardMenuOpen.value = false;
  reauthModalOpen.value = false;

  try {
    try {
      await addDoc(collection(db, "user_logout_history"), {
        user_id: currentUser.value.userId,
        user_name: currentUser.value.userName,
        logout_at: serverTimestamp(),
      });
    } catch (error) {
      console.error("ログアウト履歴保存エラー:", error);
    }

    await saveAppState();
    await signOut(auth);

    currentUser.value = null;
    currentPage.value = "dashboard";
    pageTitle.value = "Dashboard";
    companyTabs.value = [];
    activeCompanyTabId.value = null;
    companyTabStates.value = {};
  } catch (error) {
    console.error("ログアウトエラー:", error);
    window.alert("ログアウトできませんでした。");
  }
}
</script>

<template>
  <div v-if="!authStateReady" class="app-auth-loading">
    認証状態を確認しています...
  </div>

  <LoginView
    v-if="authStateReady"
    v-show="!authUser"
    @login-success="handleLoginSuccess"
  />

  <div
    v-if="authStateReady && authUser && !currentUser"
    class="app-auth-loading"
  >
    ログイン情報を確認しています...
  </div>

  <div v-if="currentUser" class="app-container">
    <SideMenu
      :current-page="currentPage"
      @select="openMenuPage"
    />

    <div class="app-main">
      <header class="app-header">
        <div class="header-left">
          <div
            v-if="currentPage === 'sales'"
            class="company-header-summary"
          >
            <span class="company-summary-name">
              {{ companyHeaderName }}
            </span>

            <span class="company-summary-kana">
              {{ companyHeaderKana }}
            </span>

            <span class="company-summary-representative">
              代表者：{{ companyHeaderRepresentative }}
            </span>

            <span class="company-summary-mobile">
              携帯：{{ companyHeaderMobile }}
            </span>
          </div>

          <h1 v-else class="page-title">{{ pageTitle }}</h1>

          <!-- Dashboardメニュー -->
          <div
            v-if="currentPage === 'dashboard'"
            ref="dashboardMenuAreaRef"
            class="dashboard-header-menu-area"
          >
            <button
              type="button"
              class="dashboard-header-menu-button"
              aria-label="Dashboardメニュー"
              :aria-expanded="dashboardMenuOpen"
              @click="dashboardMenuOpen = !dashboardMenuOpen"
            >
              <!-- アイコン：Dashboardの縦3点メニュー -->
              <EllipsisVertical
                :size="20"
                aria-hidden="true"
              />
            </button>

            <div v-if="dashboardMenuOpen" class="dashboard-header-menu">
              <button type="button" @click="toggleDashboardWidget('sales-notices')">
                営業連絡事項の表示／非表示
              </button>
              <button type="button" @click="toggleDashboardWidget('office-notices')">
                営業所別連絡事項の表示／非表示
              </button>
              <button type="button" @click="addDashboardIframe">
                iframeを追加
              </button>
            </div>
          </div>
        </div>

        <div class="header-right">
          <span>ようこそ {{ currentUser.userName }}</span>

          <!-- 設定メニューボタン -->
          <button
            type="button"
            class="settings-button"
            aria-label="設定メニュー"
            :aria-expanded="settingsMenuOpen"
            @click="settingsMenuOpen = !settingsMenuOpen"
          >

          <!-- アイコン：設定（歯車） -->
          <Settings
            :size="20"
            color="red"
            :stroke-width="1"
            aria-hidden="true"
          />
          </button>

          <div v-if="settingsMenuOpen" class="settings-menu">
            <button
              v-if="currentUser.role === 'admin'"
              type="button"
              @click="openAdminPage"
            >
              <span>管理者用</span>
            </button>
            <button type="button" @click="handleLogout">
              <span>ログアウト</span>
            </button>
          </div>
        </div>
      </header>

      <div
        v-if="currentPage === 'customers' || currentPage === 'sales'"
        class="company-workspace-tabs"
      >
        <button
          type="button"
          class="workspace-tab search-workspace-tab"
          :class="{ active: currentPage === 'customers' }"
          @click="selectCompanySearchTab"
        >
          検索一覧
        </button>

        <div class="company-tabs-list">
          <div
            v-for="tab in companyTabs"
            :key="tab.id"
            class="workspace-tab company-workspace-tab"
            :class="{
              active: currentPage === 'sales' && activeCompanyTabId === tab.id
            }"
            role="tab"
            :aria-selected="currentPage === 'sales' && activeCompanyTabId === tab.id"
            tabindex="0"
            @click="selectCompanyTab(tab.id)"
            @keydown.enter="selectCompanyTab(tab.id)"
          >
            <span class="company-tab-name" :title="tab.name">
              {{ tab.name }}
            </span>

            <!-- 会社タブを閉じるボタン -->
            <button
              type="button"
              class="company-tab-close"
              :aria-label="`${tab.name}のタブを閉じる`"
              title="タブを閉じる"
              @click.stop="closeCompanyTab(tab.id)"
            >
              ×
            </button>
          </div>
        </div>
      </div>

      <div class="app-body">
        <Dashboard
          v-if="currentPage === 'dashboard'"
          ref="dashboardRef"
          :user-id="currentUser.userId"
          :user-name="currentUser.userName"
          :branch="currentUser.branch"
        />

        <AdminPage
          v-else-if="currentPage === 'admin' && currentUser.role === 'admin'"
        />

        <CompanySearch
          v-show="currentPage === 'customers'"
          @open-company="openCompanyTab"
        />

        <CompanyPage
          v-for="tab in companyTabs"
          :key="tab.id"
          v-show="currentPage === 'sales' && activeCompanyTabId === tab.id"
          :initial-company-id="tab.id"
          :active-tab="companyTabStates[tab.id] ?? 'basic'"
          @update:active-tab="handleCompanyTabChange(tab.id, $event)"
        />

        <main
          v-if="
            currentPage !== 'dashboard' &&
            currentPage !== 'admin' &&
            currentPage !== 'customers' &&
            currentPage !== 'sales'
          "
          class="page-placeholder"
        >
          <h2>{{ pageTitle }}</h2>
          <p>この画面は準備中です。</p>
        </main>
      </div>
    </div>
  </div>

  <ReauthModal
    v-if="currentUser"
    v-model="reauthModalOpen"
    :email="currentUser.email"
    @success="handleReauthenticationSuccess"
  />
</template>