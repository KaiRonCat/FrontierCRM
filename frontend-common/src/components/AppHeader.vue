<script setup lang="ts">
import {
  computed,
  ref,
  onMounted,
  onBeforeUnmount,
} from "vue";

import {
  EllipsisVertical,
  Settings,
  ChevronUp,
  ChevronDown,
  Save,
  Search,
} from "@lucide/vue";

import EditableSelect from "./EditableSelect.vue";

import type {
  CompanyHeaderField,
} from "../composables/useCompanyHeader";

import "../styles/AppHeader.css";

interface DashboardMenuItem {
  id: string;
  title: string;
  type: string;
  visible: boolean;
  displayMode: string;
}

const props = withDefaults(
  defineProps<{
    currentPage: string;
    pageTitle: string;
    userName: string;
    userRole: string;

    companyName?: string;
    companyKana?: string;
    companyPosition?: string;
    companyRepresentative?: string;
    companyMobile?: string;

    positionOptions?: string[];
    companyMastersReady?: boolean;

    companyReady?: boolean;
    companyDirty?: boolean;
    companySaving?: boolean;

    searchFilterOpen?: boolean;
    searchFilterPinned?: boolean;

    dashboardWidgets?: DashboardMenuItem[];
  }>(),
  {
    companyName: "",
    companyKana: "",
    companyPosition: "",
    companyRepresentative: "",
    companyMobile: "",

    positionOptions: () => [],
    companyMastersReady: false,

    companyReady: false,
    companyDirty: false,
    companySaving: false,

    searchFilterOpen: false,
    searchFilterPinned: false,

    dashboardWidgets: () => [],
  },
);

const emit = defineEmits<{
  (
    event: "update-company-field",
    field: CompanyHeaderField,
    value: string
  ): void;

  (event: "search-company"): void;
  (event: "save-company"): void;
  (event: "toggle-search-filters"): void;

  (
    event: "toggle-dashboard-widget",
    id: string
  ): void;

  (event: "add-dashboard-iframe"): void;
  (event: "open-admin"): void;
  (event: "open-company-tab-settings"): void;
  (event: "logout"): void;
}>();

const settingsMenuOpen = ref(false);
const dashboardMenuOpen = ref(false);

const settingsMenuAreaRef =
  ref<HTMLElement | null>(null);

const dashboardMenuAreaRef =
  ref<HTMLElement | null>(null);

const companyDisabled = computed(
  () =>
    !props.companyReady ||
    props.companySaving,
);

// ========================================
// Dashboardウィジェット分類
// ========================================

const internalWidgets = computed(() =>
  props.dashboardWidgets.filter(
    (widget) => widget.type !== "iframe"
  )
);

const externalWidgets = computed(() =>
  props.dashboardWidgets.filter(
    (widget) => widget.type === "iframe"
  )
);

function closeMenus(): void {
  settingsMenuOpen.value = false;
  dashboardMenuOpen.value = false;
}

function toggleSettingsMenu(): void {
  settingsMenuOpen.value =
    !settingsMenuOpen.value;

  dashboardMenuOpen.value = false;
}

function toggleDashboardMenu(): void {
  dashboardMenuOpen.value =
    !dashboardMenuOpen.value;

  settingsMenuOpen.value = false;
}

function handleDocumentClick(
  event: MouseEvent
): void {
  const target = event.target;

  if (!(target instanceof Node)) {
    return;
  }

  if (
    !settingsMenuAreaRef.value?.contains(target)
  ) {
    settingsMenuOpen.value = false;
  }

  if (
    !dashboardMenuAreaRef.value?.contains(target)
  ) {
    dashboardMenuOpen.value = false;
  }
}

onMounted(() => {
  document.addEventListener(
    "click",
    handleDocumentClick,
  );
});

onBeforeUnmount(() => {
  document.removeEventListener(
    "click",
    handleDocumentClick,
  );
});

function updateCompanyField(
  field: CompanyHeaderField,
  event: Event
): void {
  const target = event.target;

  if (!(target instanceof HTMLInputElement)) {
    return;
  }

  emit(
    "update-company-field",
    field,
    target.value,
  );
}

function updatePosition(
  value: string
): void {
  emit(
    "update-company-field",
    "rep_position",
    value,
  );
}

function searchCompany(): void {
  if (
    !props.companyReady ||
    !props.companyMastersReady ||
    !props.companyName.trim()
  ) {
    return;
  }

  emit("search-company");
}

function saveCompany(): void {
  if (
    !props.companyReady ||
    !props.companyDirty ||
    props.companySaving
  ) {
    return;
  }

  emit("save-company");
}

function toggleSearchFilters(): void {
  if (props.searchFilterPinned) {
    return;
  }

  emit("toggle-search-filters");
}

function toggleDashboardWidget(
  id: string
): void {
  emit(
    "toggle-dashboard-widget",
    id,
  );
}

function addDashboardIframe(): void {
  closeMenus();
  emit("add-dashboard-iframe");
}

function openAdminPage(): void {
  closeMenus();
  emit("open-admin");
}

function openCompanyTabSettings(): void {
  closeMenus();
  emit("open-company-tab-settings");
}

function logout(): void {
  closeMenus();
  emit("logout");
}

defineExpose({
  closeMenus,
});
</script>

<template>
  <header class="app-header">
    <div class="app-header-top">

      <div class="header-left">

        <!-- 会社詳細の基本情報 -->

        <div
          v-if="currentPage === 'sales'"
          class="company-header-summary"
        >
          <div class="company-summary-name-group">
            <input
              type="text"
              class="company-summary-name"
              placeholder="会社名"
              aria-label="会社名"
              :value="companyName"
              :disabled="companyDisabled"
              maxlength="255"
              @input="updateCompanyField('name', $event)"
            />

            <button
              type="button"
              class="company-header-search-button"
              title="会社名＋都道府県でGoogle検索"
              aria-label="会社名＋都道府県でGoogle検索"
              :disabled="
                !companyReady ||
                !companyMastersReady ||
                !companyName.trim()
              "
              @click="searchCompany"
            >
              <Search
                :size="21"
                aria-hidden="true"
              />
            </button>
          </div>

          <input
            type="text"
            class="company-summary-kana"
            placeholder="カナ"
            aria-label="カナ"
            :value="companyKana"
            :disabled="companyDisabled"
            maxlength="255"
            @input="updateCompanyField('kana', $event)"
          />

          <div class="company-summary-position">
            <EditableSelect
              :model-value="companyPosition"
              :options="positionOptions"
              :disabled="companyDisabled"
              :max-length="255"
              placeholder="役職"
              @update:model-value="updatePosition"
            />
          </div>

          <input
            type="text"
            class="company-summary-representative"
            placeholder="代表者名"
            aria-label="代表者名"
            :value="companyRepresentative"
            :disabled="companyDisabled"
            maxlength="255"
            @input="updateCompanyField('rep_name', $event)"
          />

          <input
            type="tel"
            class="company-summary-mobile"
            placeholder="携帯番号"
            aria-label="携帯番号"
            :value="companyMobile"
            :disabled="companyDisabled"
            maxlength="50"
            @input="updateCompanyField('rep_mobile', $event)"
          />
        </div>

        <!-- 通常のページタイトル -->

        <h1
          v-else
          class="page-title"
        >
          {{ pageTitle }}
        </h1>

        <!-- 詳細検索表示切替 -->

        <button
          v-if="currentPage === 'customers'"
          type="button"
          class="company-search-toggle-button"
          :class="{ active: searchFilterOpen }"
          :disabled="searchFilterPinned"
          :aria-expanded="searchFilterOpen"
          :aria-label="
            searchFilterPinned
              ? '詳細検索をピン留め中'
              : searchFilterOpen
                ? '詳細検索を閉じる'
                : '詳細検索を開く'
          "
          :title="
            searchFilterPinned
              ? '詳細検索をピン留め中'
              : searchFilterOpen
                ? '詳細検索を閉じる'
                : '詳細検索を開く'
          "
          @click="toggleSearchFilters"
        >
          <ChevronUp
            v-if="searchFilterOpen"
            :size="22"
            aria-hidden="true"
          />

          <ChevronDown
            v-else
            :size="22"
            aria-hidden="true"
          />
        </button>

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
            @click="toggleDashboardMenu"
          >
            <EllipsisVertical
              :size="20"
              aria-hidden="true"
            />
          </button>

          <div
            v-if="dashboardMenuOpen"
            class="dashboard-header-menu"
          >
            <div class="dashboard-menu-heading">
              ウィジェット表示設定
            </div>

            <div class="dashboard-menu-columns">

              <!-- CRM内 -->

              <section class="dashboard-menu-column">

                <div class="dashboard-menu-section-heading">
                  CRM内
                </div>

                <button
                  v-for="widget in internalWidgets"
                  :key="widget.id"
                  type="button"
                  class="dashboard-menu-widget"
                  role="switch"
                  :aria-checked="widget.visible"
                  @click.stop="toggleDashboardWidget(widget.id)"
                >
                  <span class="dashboard-menu-widget-info">
                    <span class="dashboard-menu-widget-title">
                      {{ widget.title }}
                    </span>

                    <span class="dashboard-menu-widget-mode">
                      {{
                        widget.displayMode === "button"
                          ? "ボタン"
                          : "サムネイル"
                      }}
                    </span>
                  </span>

                  <span
                    class="dashboard-menu-switch"
                    :class="{ 'is-on': widget.visible }"
                  >
                    <span class="dashboard-menu-switch-thumb" />
                  </span>
                </button>

                <div
                  v-if="dashboardWidgets.length === 0"
                  class="dashboard-menu-heading"
                >
                  ウィジェット情報を読み込み中...
                </div>

              </section>

              <!-- 外部サイト -->

              <section class="dashboard-menu-column">

                <div class="dashboard-menu-section-heading">
                  外部サイト
                </div>

                <button
                  v-for="widget in externalWidgets"
                  :key="widget.id"
                  type="button"
                  class="dashboard-menu-widget"
                  role="switch"
                  :aria-checked="widget.visible"
                  @click.stop="toggleDashboardWidget(widget.id)"
                >
                  <span class="dashboard-menu-widget-info">
                    <span class="dashboard-menu-widget-title">
                      {{ widget.title }}
                    </span>

                    <span class="dashboard-menu-widget-mode">
                      {{
                        widget.displayMode === "button"
                          ? "ボタン"
                          : "サムネイル"
                      }}
                    </span>
                  </span>

                  <span
                    class="dashboard-menu-switch"
                    :class="{ 'is-on': widget.visible }"
                  >
                    <span class="dashboard-menu-switch-thumb" />
                  </span>
                </button>

                <div class="dashboard-menu-divider" />

                <button
                  type="button"
                  class="dashboard-menu-add"
                  @click="addDashboardIframe"
                >
                  ＋ 外部サイトを追加
                </button>

              </section>

            </div>
          </div>
        </div>
      </div>

      <!-- ヘッダー右側 -->

      <div class="header-right">

        <button
          v-if="currentPage === 'sales'"
          type="button"
          class="company-save-button"
          :disabled="
            !companyReady ||
            !companyDirty ||
            companySaving
          "
          @click="saveCompany"
        >
          <Save
            :size="18"
            aria-hidden="true"
          />

          <span>
            {{ companySaving ? "保存中..." : "保存" }}
          </span>
        </button>

        <span class="header-user-name">
          ようこそ {{ userName }}
        </span>

        <div
          ref="settingsMenuAreaRef"
          class="settings-menu-area"
        >
          <button
            type="button"
            class="settings-button"
            aria-label="設定メニュー"
            :aria-expanded="settingsMenuOpen"
            @click="toggleSettingsMenu"
          >
            <Settings
              :size="20"
              color="red"
              :stroke-width="1"
              aria-hidden="true"
            />
          </button>

          <div
            v-if="settingsMenuOpen"
            class="settings-menu"
          >
            <button
              v-if="userRole === 'admin'"
              type="button"
              @click="openAdminPage"
            >
              <span>管理者用</span>
            </button>

            <button
              type="button"
              @click="openCompanyTabSettings"
            >
              <span>会社詳細タブ設定</span>
            </button>

            <button
              type="button"
              @click="logout"
            >
              <span>ログアウト</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </header>
</template>
