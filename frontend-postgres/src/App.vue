
<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from "vue";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { auth } from "./firebase";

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

type CompanyTab =
  | "basic"
  | "contacts"
  | "deliveries"
  | "legacy"
  | "visits";

interface OpenCompanyPayload {
  id: string;
  name: string;
}

type DashboardMenuAction = {
  toggleDashboardWidget: (id: string) => void;
  addIframe: () => void;
};

const currentUser = ref<LoginUser | null>(null);

const authUser = ref<User | null>(null);
const authStateReady = ref(false);
let unsubscribeAuthState: (() => void) | null = null;

const settingsMenuOpen = ref(false);
const dashboardMenuOpen = ref(false);
const currentPage = ref<AppPage>("dashboard");

const dashboardRef = ref<DashboardMenuAction | null>(null);
const dashboardMenuAreaRef = ref<HTMLElement | null>(null);

const reauthModalOpen = ref(false);

const selectedCompanyId = ref("");
const companyActiveTab = ref<CompanyTab>("basic");

const pageTitles: Record<AppPage, string> = {
  dashboard: "Dashboard",
  admin: "管理者用",
  customers: "顧客管理",
  sales: "営業管理",
  contracts: "契約管理",
  products: "製品管理",
  maintenance: "保守管理",
  schedule: "スケジュール",
  todo: "ToDo",
  notices: "お知らせ",
  shared: "共有情報",
};

const pageTitle = ref("Dashboard");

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
  if (!currentUser.value || !auth.currentUser) {
    return;
  }

  reauthModalOpen.value = true;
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
});

function handleLoginSuccess(user: LoginUser): void {
  currentUser.value = user;
  currentPage.value = "dashboard";
  pageTitle.value = "Dashboard";
  selectedCompanyId.value = "";
  companyActiveTab.value = "basic";
}

function openMenuPage(page: string): void {
  if (!(page in pageTitles)) {
    return;
  }

  currentPage.value = page as AppPage;
  pageTitle.value = pageTitles[currentPage.value];
  settingsMenuOpen.value = false;
  dashboardMenuOpen.value = false;
}

function openAdminPage(): void {
  if (currentUser.value?.role !== "admin") {
    return;
  }

  currentPage.value = "admin";
  pageTitle.value = "管理者用";
  settingsMenuOpen.value = false;
  dashboardMenuOpen.value = false;
}

function openCompany(payload: OpenCompanyPayload): void {
  selectedCompanyId.value = String(payload.id);
  companyActiveTab.value = "basic";

  currentPage.value = "sales";
  pageTitle.value = "営業管理";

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
  if (!currentUser.value) {
    return;
  }

  settingsMenuOpen.value = false;
  dashboardMenuOpen.value = false;
  reauthModalOpen.value = false;

  try {
    await signOut(auth);

    currentUser.value = null;
    currentPage.value = "dashboard";
    pageTitle.value = "Dashboard";
    selectedCompanyId.value = "";
    companyActiveTab.value = "basic";
  } catch (error) {
    console.error("ログアウトエラー:", error);
    window.alert("ログアウトできませんでした。");
  }
}
</script>

<template>
  <div
    v-if="!authStateReady"
    class="app-auth-loading"
  >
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

  <div
    v-if="currentUser"
    class="app-container"
  >
    <SideMenu
      :current-page="currentPage"
      @select="openMenuPage"
    />

    <div class="app-main">
      <header class="app-header">
        <div class="header-left">
          <h1 class="page-title">{{ pageTitle }}</h1>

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
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <circle cx="12" cy="5" r="1.8" />
                <circle cx="12" cy="12" r="1.8" />
                <circle cx="12" cy="19" r="1.8" />
              </svg>
            </button>

            <div
              v-if="dashboardMenuOpen"
              class="dashboard-header-menu"
            >
              <button
                type="button"
                @click="toggleDashboardWidget('sales-notices')"
              >
                営業連絡事項の表示／非表示
              </button>

              <button
                type="button"
                @click="toggleDashboardWidget('office-notices')"
              >
                営業所別連絡事項の表示／非表示
              </button>

              <button
                type="button"
                @click="addDashboardIframe"
              >
                iframeを追加
              </button>
            </div>
          </div>
        </div>

        <div class="header-right">
          <span>ようこそ {{ currentUser.userName }}</span>

          <button
            type="button"
            class="settings-button"
            aria-label="設定メニュー"
            :aria-expanded="settingsMenuOpen"
            @click="settingsMenuOpen = !settingsMenuOpen"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 1.7-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1 1.55V21h-2.4v-.21a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.88.34l-.06.06-1.7-1.7.06-.06A1.7 1.7 0 0 0 8.4 15a1.7 1.7 0 0 0-1.55-1H6v-2.4h.85a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.88L8 8.66l1.7-1.7.06.06a1.7 1.7 0 0 0 1.88.34 1.7 1.7 0 0 0 1-1.55V5h2.4v.81a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.88-.34l.06-.06 1.7 1.7-.06.06A1.7 1.7 0 0 0 19.4 10c.25.6.84 1 1.55 1H21v2.4h-.05a1.7 1.7 0 0 0-1.55 1.6Z" />
            </svg>
          </button>

          <div
            v-if="settingsMenuOpen"
            class="settings-menu"
          >
            <button
              v-if="currentUser.role === 'admin'"
              type="button"
              @click="openAdminPage"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
                <circle cx="12" cy="10" r="2.5" />
                <path d="M8 17c.8-2 2.1-3 4-3s3.2 1 4 3" />
              </svg>
              <span>管理者用</span>
            </button>

            <button
              type="button"
              @click="handleLogout"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M10 17l5-5-5-5" />
                <path d="M15 12H3" />
                <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
              </svg>
              <span>ログアウト</span>
            </button>
          </div>
        </div>
      </header>

      <div class="app-body">
        <Dashboard
          v-if="currentPage === 'dashboard'"
          ref="dashboardRef"
          :user-id="currentUser.userId"
          :user-name="currentUser.userName"
          :branch="currentUser.branch"
        />

        <AdminPage
          v-else-if="
            currentPage === 'admin' &&
            currentUser.role === 'admin'
          "
        />

        <CompanySearch
          v-else-if="currentPage === 'customers'"
          @open-company="openCompany"
        />

        <CompanyPage
          v-else-if="currentPage === 'sales'"
          :initial-company-id="selectedCompanyId"
          v-model:active-tab="companyActiveTab"
        />

        <main
          v-else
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
