<script setup lang="ts">
import { onMounted, ref } from "vue";

import {
  companySearchPreviewTarget,
} from "../../composables/companySearchPreviewTarget";

import {
  useCompanyColumns,
} from "../../composables/useCompanyColumns";

import {
  useCompanySearch,
  type Company,
} from "../../composables/useCompanySearch";

import {
  useCompanySearchSettings,
} from "../../composables/useCompanySearchSettings";

import {
  useCompanySearchLayout,
} from "../../composables/useCompanySearchLayout";

import {
  useCompanySearchFormat,
} from "../../composables/useCompanySearchFormat";

import {
  useCompanySearchData,
} from "../../composables/useCompanySearchData";

import {
  useCompanySearchLinks,
} from "../../composables/useCompanySearchLinks";

import {
  useCompanySearchPagination,
} from "../../composables/useCompanySearchPagination";

import {
  useCompanySort,
  type SortDirection,
} from "../../composables/useCompanySort";

import {
  useGoogleMaps,
} from "../../composables/useGoogleMaps";

import CompanySearchFilter from "./CompanySearchFilter.vue";
import CompanySearchToolbar from "./CompanySearchToolbar.vue";
import CompanySearchTable from "./CompanySearchTable.vue";
import CompanySearchSettings from "./CompanySearchSettings.vue";
import CompanyShare from "./CompanyShare.vue";

import GoogleCalendarModal from "../../components/GoogleCalendarModal.vue";

import "./CompanySearch.css";

const props = defineProps<{
  userEmail: string;
}>();

const emit = defineEmits<{
  (event: "open-company", company: {
    id: string;
    name: string;
  }): void;

  (event: "open-selected-companies", companies: {
    id: string;
    name: string;
  }[]): void;

  (event: "filter-state-change", state: {
    open: boolean;
    pinned: boolean;
  }): void;
}>();

// 会社情報・検索用マスター取得
const {
  companies,
  prefectures,
  searchAreas,
  softwareMaster,
  softwareNames,
  isLoading,
  errorMessage,
  masterErrorMessage,
  loadCompanies,
  refreshSearchMasters,
} = useCompanySearchData();

// シェア率ページ
const shareOpen = ref(false);

// 外部検索リンク
const {
  getCompanyCellLink,
} = useCompanySearchLinks();

function getCellLink(
  company: Record<string, unknown>,
  key: string,
): string | null {
  return getCompanyCellLink(
    company,
    key,
    prefectures.value,
  );
}

// 一覧表示設定
const columnSettingsOpen = ref(false);

// Google Maps
const {
  openGoogleMaps,
} = useGoogleMaps();

// Googleカレンダー
const calendarModalOpen = ref(false);
const calendarCompanyNames = ref<string[]>([]);

// 列設定管理
const {
  columns,
  defaultColumns,
  visibleColumns,
  applyColumnSettings,
  reorderVisibleColumns,
  setColumnWidth,
  restoreColumnSettings,
} = useCompanyColumns();

// 一覧表示形式
const {
  formatCell,
  formatDate,
} = useCompanySearchFormat(softwareNames);

// 検索処理
const {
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
} = useCompanySearch({
  companies,
  prefectures,
  searchAreas,
  softwareMaster,
  columns,
  formatCell,
  formatDate,
});

// 並び替え
const {
  sortKey,
  sortDirection,
  sortedCompanies,
  changeSort,
} = useCompanySort(
  filteredCompanies,
  formatCell,
);

// ページ管理・選択管理
const {
  selectedCompanyIds,
  pageSize,
  currentPage,
  totalPages,
  paginatedCompanies,
  displayStart,
  displayEnd,
  allFilteredSelected,
  changePageSize,
  previousPage,
  nextPage,
  clearCompanySelection,
  resetPagination,
} = useCompanySearchPagination(sortedCompanies);

// ユーザー別検索設定
const {
  filterOpen,
  filterPinned,
  settingsError,
  toggleFilters,
  togglePin,
  restoreSettings,
} = useCompanySearchSettings({
  keyword,
  searchMode,
  filters,
  currentPage,

  onFilterStateChange: (state) => {
    emit("filter-state-change", state);
  },
});

// ユーザー別一覧表示設定
const {
  layoutError,
  restoreLayoutSettings,
} = useCompanySearchLayout({
  columns,
  pageSize,
  sortKey,
  sortDirection,
  restoreColumnSettings,
});

// 一覧の並び替え
function handleSort(
  key: string,
  direction: SortDirection,
): void {
  changeSort(key, direction);

  currentPage.value = 1;
}

// 会社詳細を開く
function openCompany(company: Company): void {
  emit("open-company", {
    id: String(company.id),
    name: company.name ?? "会社名未設定",
  });
}

// 選択した会社を一括で開く
function openSelectedCompanies(): void {
  const selectedIds = new Set(
    selectedCompanyIds.value,
  );

  const selected = companies.value
    .filter(
      (company) => selectedIds.has(company.id),
    )
    .map((company) => ({
      id: String(company.id),
      name: company.name ?? "会社名未設定",
    }));

  if (selected.length > 0) {
    emit("open-selected-companies", selected);
  }
}

// Google Mapsに連携
function openMap(): void {
  const selectedIds = new Set(
    selectedCompanyIds.value,
  );

  const selectedNames = companies.value
    .filter(
      (company) => selectedIds.has(company.id),
    )
    .map((company) =>
      [
        company.name,
        company.address1,
        company.address2,
      ]
        .map((value) => value?.trim() ?? "")
        .filter(Boolean)
        .join(" "),
    )
    .filter(Boolean);

  openGoogleMaps(selectedNames);
}

// Googleカレンダー予定登録
function openCalendarModal(): void {
  const selectedIds = new Set(
    selectedCompanyIds.value,
  );

  const selectedNames = companies.value
    .filter(
      (company) => selectedIds.has(company.id),
    )
    .map(
      (company) =>
        company.name?.trim() || "会社名未設定",
    );

  if (selectedNames.length === 0) {
    return;
  }

  calendarCompanyNames.value = selectedNames;
  calendarModalOpen.value = true;
}

// 会社一覧の読み込み
async function initializeCompanies(): Promise<void> {
  const success = await loadCompanies();

  if (success) {
    resetPagination();
  }
}

// 検索用マスターの再読み込み
async function reloadSearchMasters(): Promise<boolean> {
  const success = await refreshSearchMasters();

  if (!success) {
    return false;
  }

  if (currentPage.value > totalPages.value) {
    currentPage.value = totalPages.value;
  }

  return true;
}

// 初期読み込み
onMounted(async () => {
  await Promise.all([
    initializeCompanies(),
    restoreSettings(),
    restoreLayoutSettings(),
  ]);
});

// 旧サムネイルとの互換性
const dashboardPreview = {
  columns: [] as string[],
  rows: [] as string[][],
  totalCount: 0,
  loading: false,
  error: "",
};

// App.vueへの公開
defineExpose({
  toggleFilters,
  reloadSearchMasters,
  dashboardPreview,
});
</script>

<template>
  <div class="company-search-host">

    <!-- 詳細検索パネル -->
    <Teleport defer to="#company-search-filter-host">
      <div
        v-show="filterOpen"
        class="company-search company-search-filter-container"
        style="display: contents"
      >
        <CompanySearchFilter
          v-model:filters="filters"
          :filter-open="filterOpen"
          :filter-pinned="filterPinned"
          :visible-prefectures="visiblePrefectures"
          :available-sales-areas="availableSalesAreas"
          :available-districts="availableDistricts"
          :available-ranks="availableRanks"
          :maintenance-software="maintenanceSoftware"
          :body-software="bodySoftware"
          @toggle-pin="togglePin"
          @change-prefecture="changePrefecture"
          @change-sales-area="changeSalesArea"
          @clear-filters="clearFilters"
        />
      </div>
    </Teleport>

    <!-- 通常画面とダッシュボードで共通使用 -->
    <Teleport
      :to="companySearchPreviewTarget ?? 'body'"
      :disabled="!companySearchPreviewTarget"
    >
      <main class="company-search">

        <!-- 検索設定エラー -->
        <div
          v-if="settingsError"
          class="company-search-settings-error"
        >
          {{ settingsError }}
        </div>

        <!-- 一覧表示設定エラー -->
        <div
          v-if="layoutError"
          class="company-search-settings-error"
        >
          {{ layoutError }}
        </div>

        <!-- 検索用マスター更新エラー -->
        <div
          v-if="masterErrorMessage"
          class="company-search-settings-error"
        >
          {{ masterErrorMessage }}
        </div>

        <!-- キーワード検索・ページ操作 -->
        <CompanySearchToolbar
          v-show="!shareOpen"
          v-model:keyword="keyword"
          v-model:search-mode="searchMode"
          v-model:page-size="pageSize"
          :current-page="currentPage"
          :total-pages="totalPages"
          :display-start="displayStart"
          :display-end="displayEnd"
          :total-count="filteredCompanies.length"
          :selected-count="selectedCompanyIds.length"
          @open-map="openMap"
          @open-calendar="openCalendarModal"
          @open-settings="columnSettingsOpen = true"
          @open-share="shareOpen = true"
          @change-page-size="changePageSize"
          @previous-page="previousPage"
          @next-page="nextPage"
          @open-selected-companies="openSelectedCompanies"
          @clear-selection="clearCompanySelection"
        />

        <!-- 読み込み中 -->
        <div
          v-if="isLoading"
          class="company-search-message"
        >
          会社情報を読み込んでいます...
        </div>

        <!-- エラー表示 -->
        <div
          v-else-if="errorMessage"
          class="company-search-error"
        >
          {{ errorMessage }}
        </div>

        <template v-else>

          <!-- シェア率ページ -->
          <CompanyShare
            v-if="shareOpen"
            :companies="filteredCompanies"
            :software-master="softwareMaster"
            @close="shareOpen = false"
          />

          <!-- 会社一覧 -->
          <CompanySearchTable
            v-show="!shareOpen"
            :columns="visibleColumns"
            v-model:selected-company-ids="selectedCompanyIds"
            v-model:all-selected="allFilteredSelected"
            :companies="paginatedCompanies"
            :format-cell="formatCell"
            :sort-key="sortKey"
            :sort-direction="sortDirection"
            :get-cell-link="getCellLink"
            @sort="handleSort"
            @update:columns="reorderVisibleColumns"
            @resize-column="setColumnWidth"
            @open-company="openCompany"
          />

        </template>

      </main>
    </Teleport>

    <!-- 一覧表示設定モーダル -->
    <CompanySearchSettings
      v-model="columnSettingsOpen"
      :columns="columns"
      :default-columns="defaultColumns"
      @save="applyColumnSettings"
    />

    <!-- Googleカレンダー予定登録モーダル -->
    <GoogleCalendarModal
      v-model="calendarModalOpen"
      :company-names="calendarCompanyNames"
      :user-email="props.userEmail"
    />

  </div>
</template>
