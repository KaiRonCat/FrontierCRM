<script setup lang="ts">
import {
  computed,
} from "vue";

import {
  MapPinned,
  CalendarDays,
  Settings,
  Building2,
  Phone,
  UserRound,
  FileSearch,
} from "@lucide/vue";

import type {
  SearchMode,
} from "../../composables/useCompanySearch";

import "./CompanySearchToolbar.css";

const keyword = defineModel<string>(
  "keyword",
  { required: true }
);

const searchMode = defineModel<SearchMode>(
  "searchMode",
  { required: true }
);

const pageSize = defineModel<number>(
  "pageSize",
  { required: true }
);

defineProps<{
  currentPage: number;
  totalPages: number;
  displayStart: number;
  displayEnd: number;
  totalCount: number;
  selectedCount: number;
}>();

const emit = defineEmits<{
  (event: "open-map"): void;
  (event: "open-calendar"): void;
  (event: "open-settings"): void;
  (event: "open-share"): void;
  (event: "change-page-size"): void;
  (event: "previous-page"): void;
  (event: "next-page"): void;
  (event: "open-selected-companies"): void;
  (event: "clear-selection"): void;
}>();

// 検索対象一覧
const searchModes = [
  {
    key: "name" as const,
    label: "会社名・フリガナ検索",
    icon: Building2,
    placeholder: "会社名・フリガナ",
  },
  {
    key: "phone" as const,
    label: "電話・FAX・携帯電話検索",
    icon: Phone,
    placeholder: "電話・FAX・携帯番号",
  },
  {
    key: "representative" as const,
    label: "社長名検索",
    icon: UserRound,
    placeholder: "社長名・代表者名",
  },
  {
    key: "note" as const,
    label: "備考のあいまい検索",
    icon: FileSearch,
    placeholder: "備考を検索",
  },
];

// 検索窓の案内文字
const searchPlaceholder = computed(() =>
  searchModes.find(
    (item) => item.key === searchMode.value
  )?.placeholder ?? "会社名・フリガナ"
);

// 検索対象切り替え
function changeSearchMode(
  mode: SearchMode
): void {
  searchMode.value = mode;
}
</script>

<template>
  <div class="company-search-toolbar">

    <!-- Google Maps・カレンダー・キーワード検索 -->
    <div class="company-search-controls">

      <!-- Google Maps：最適ルート検索 -->
      <button
        type="button"
        class="company-search-map-button"
        title="Google Maps・最適ルート検索"
        aria-label="Google Maps・最適ルート検索"
        :disabled="selectedCount === 0"
        @click="emit('open-map')"
      >
        <MapPinned
          :size="20"
          aria-hidden="true"
        />
      </button>

      <!-- Googleカレンダー：予定登録 -->
      <button
        type="button"
        class="company-search-calendar-button"
        title="Googleカレンダー・予定登録"
        aria-label="Googleカレンダー・予定登録"
        :disabled="selectedCount === 0"
        @click="emit('open-calendar')"
      >
        <CalendarDays
          :size="20"
          aria-hidden="true"
        />
      </button>

      <!-- キーワード検索 -->
      <input
        v-model="keyword"
        type="search"
        class="company-search-input"
        :placeholder="searchPlaceholder"
        :aria-label="searchPlaceholder"
        :inputmode="
          searchMode === 'phone'
            ? 'tel'
            : 'search'
        "
      />

      <!-- 検索対象切り替え -->
      <div
        class="company-search-mode-buttons"
        role="group"
        aria-label="検索対象"
      >
        <button
          v-for="mode in searchModes"
          :key="mode.key"
          type="button"
          class="company-search-mode-button"
          :class="{
            'is-active': searchMode === mode.key
          }"
          :title="mode.label"
          :aria-label="mode.label"
          :aria-pressed="searchMode === mode.key"
          @click="changeSearchMode(mode.key)"
        >
          <component
            :is="mode.icon"
            :size="18"
            aria-hidden="true"
          />
        </button>
      </div>

    </div>

    <div class="company-search-pagination">

      <!-- シェア率 -->
      <div class="company-search-page-buttons">
        <button
          type="button"
          title="シェア率を表示"
          @click="emit('open-share')"
        >
          シェア率
        </button>
      </div>

      <!-- 表示件数 -->
      <div class="company-search-page-size">
        <label for="company-page-size">
          表示件数
        </label>

        <input
          id="company-page-size"
          v-model.number="pageSize"
          type="number"
          min="1"
          step="1"
          @change="emit('change-page-size')"
        />

        <span>件</span>
      </div>

      <!-- ページ切り替え -->
      <div class="company-search-page-buttons">
        <button
          type="button"
          :disabled="currentPage <= 1"
          @click="emit('previous-page')"
        >
          前へ
        </button>

        <span>
          {{ currentPage }} / {{ totalPages }}
        </span>

        <button
          type="button"
          :disabled="currentPage >= totalPages"
          @click="emit('next-page')"
        >
          次へ
        </button>
      </div>

      <!-- 検索結果件数 -->
      <div class="company-search-result-info">
        {{ displayStart.toLocaleString() }}～
        {{ displayEnd.toLocaleString() }}件 /
        全 {{ totalCount.toLocaleString() }}件
      </div>

      <!-- 選択件数 -->
      <span class="company-search-selected">
        選択中：{{ selectedCount }}社
      </span>

      <!-- 選択した会社の操作・一覧表示設定 -->
      <div class="company-search-selection-controls">

        <div class="company-search-page-buttons company-search-selection-buttons">
          <button
            type="button"
            :disabled="selectedCount === 0"
            @click="emit('open-selected-companies')"
          >
            選択した会社を開く
          </button>

          <button
            type="button"
            :disabled="selectedCount === 0"
            @click="emit('clear-selection')"
          >
            選択解除
          </button>
        </div>

        <!-- 一覧表示設定 -->
        <button
          type="button"
          class="company-search-column-settings-button"
          title="一覧表示設定"
          aria-label="一覧表示設定"
          @click="emit('open-settings')"
        >
          <Settings
            :size="18"
            color="green"
            aria-hidden="true"
          />
        </button>

      </div>

    </div>
  </div>
</template>
