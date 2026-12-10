<script setup lang="ts">
import {
  Pin,    // ピン留め
  PinOff, // ピン留め解除
  Circle, // 除外条件をすべて有効
  X,      // 除外条件をすべて解除
} from "@lucide/vue";

import type {
  SearchFilters,
} from "../../composables/useCompanySearch";

import "./CompanySearchFilter.css";

interface Prefecture {
  code: string;
  name: string;
}

interface Software {
  id: string;
  name_short: string;
}

// 詳細検索条件
const filters = defineModel<SearchFilters>(
  "filters",
  { required: true }
);

// 親画面から受け取る情報
defineProps<{
  filterOpen: boolean;
  filterPinned: boolean;

  visiblePrefectures: Prefecture[];
  availableSalesAreas: string[];
  availableDistricts: string[];
  availableRanks: string[];
  maintenanceSoftware: Software[];
  bodySoftware: Software[];
}>();

// 親画面へのイベント通知
const emit = defineEmits<{
  (event: "toggle-pin"): void;
  (event: "change-prefecture"): void;
  (event: "change-sales-area"): void;
  (event: "clear-filters"): void;
}>();

// 検索条件の変更
function updateFilter(
  key: keyof SearchFilters,
  event: Event
): void {
  const target = event.target as
    HTMLInputElement | HTMLSelectElement;

  const value =
    target instanceof HTMLInputElement &&
    target.type === "checkbox"
      ? target.checked
      : target.value;

  filters.value = {
    ...filters.value,
    [key]: value,
  };

  if (key === "pref_code") {
    emit("change-prefecture");
  }

  if (key === "sales_area_name") {
    emit("change-sales-area");
  }
}

// 5項目の除外条件を一括変更
function setExclusions(
  checked: boolean
): void {
  filters.value = {
    ...filters.value,

    exclude_rank_x: checked,
    exclude_software_mark: checked,
    exclude_external: checked,
    exclude_closed: checked,
    exclude_elderly: checked,
  };
}
</script>

<template>
  <section
    v-show="filterOpen"
    class="company-search-filter-panel"
  >

    <div class="company-search-filter-grid">

      <!-- 1段目 -->

      <!-- 都道府県 -->
      <div class="company-search-filter-field">
        <label for="filter-prefecture">
          都道府県
        </label>

        <select
          id="filter-prefecture"
          :value="filters.pref_code"
          @change="
            updateFilter('pref_code', $event)
          "
        >
          <option value="">すべて</option>

          <option
            v-for="item in visiblePrefectures"
            :key="item.code"
            :value="item.code"
          >
            {{ item.name }}
          </option>
        </select>
      </div>

      <!-- 市町村 -->
      <div class="company-search-filter-field">
        <label for="filter-district">
          市町村
        </label>

        <select
          id="filter-district"
          :value="filters.chiku_name"
          @change="
            updateFilter('chiku_name', $event)
          "
        >
          <option value="">すべて</option>

          <option
            v-for="item in availableDistricts"
            :key="item"
            :value="item"
          >
            {{ item }}
          </option>
        </select>
      </div>

      <!-- ランク -->
      <div class="company-search-filter-field">
        <label for="filter-rank">
          ランク
        </label>

        <select
          id="filter-rank"
          :value="filters.rank"
          @change="
            updateFilter('rank', $event)
          "
        >
          <option value="">すべて</option>

          <option
            v-for="item in availableRanks"
            :key="item"
            :value="item"
          >
            {{ item }}
          </option>
        </select>

        <input
          type="checkbox"
          class="company-search-exclusion-checkbox"
          :checked="filters.exclude_rank_x"
          title="ランク「✕」を除外"
          aria-label="ランク「✕」を除外"
          @change="
            updateFilter('exclude_rank_x', $event)
          "
        />
      </div>

      <!-- 整備ソフト -->
      <div class="company-search-filter-field">
        <label for="filter-software">
          整備ソフト
        </label>

        <select
          id="filter-software"
          :value="filters.software_id"
          @change="
            updateFilter('software_id', $event)
          "
        >
          <option value="">すべて</option>

          <option
            v-for="item in maintenanceSoftware"
            :key="item.id"
            :value="item.id"
          >
            {{ item.name_short }}
          </option>
        </select>

        <input
          type="checkbox"
          class="company-search-exclusion-checkbox"
          :checked="filters.exclude_software_mark"
          title="整備ソフト「※」を除外"
          aria-label="整備ソフト「※」を除外"
          @change="
            updateFilter(
              'exclude_software_mark',
              $event
            )
          "
        />
      </div>

      <!-- 鈑金ソフト -->
      <div class="company-search-filter-field">
        <label for="filter-body-software">
          鈑金ソフト
        </label>

        <select
          id="filter-body-software"
          :value="filters.b_software_id"
          @change="
            updateFilter('b_software_id', $event)
          "
        >
          <option value="">すべて</option>

          <option
            v-for="item in bodySoftware"
            :key="item.id"
            :value="item.id"
          >
            {{ item.name_short }}
          </option>
        </select>
      </div>

      <!-- 契約終了年月 -->
      <div class="company-search-filter-field">
        <label for="filter-contract-end">
          契約終了
        </label>

        <input
          id="filter-contract-end"
          type="month"
          :value="filters.contract_end_month"
          title="指定年月までに契約が終了する会社"
          @input="
            updateFilter(
              'contract_end_month',
              $event
            )
          "
        />

        <span>まで</span>
      </div>

      <!-- ピン留め -->
      <div class="company-search-filter-header">
        <button
          type="button"
          class="company-search-pin-button"
          :class="{ active: filterPinned }"
          :aria-pressed="filterPinned"
          :aria-label="
            filterPinned
              ? 'ピン留め解除'
              : 'ピン留め'
          "
          :title="
            filterPinned
              ? 'ピン留め解除'
              : 'ピン留め'
          "
          @click="emit('toggle-pin')"
        >
          <PinOff
            v-if="filterPinned"
            :size="18"
            aria-hidden="true"
          />

          <Pin
            v-else
            :size="18"
            aria-hidden="true"
          />
        </button>
      </div>

      <!-- 2段目 -->

      <!-- 営業エリア -->
      <div class="company-search-filter-field">
        <label for="filter-sales-area">
          営業エリア
        </label>

        <select
          id="filter-sales-area"
          :value="filters.sales_area_name"
          @change="
            updateFilter('sales_area_name', $event)
          "
        >
          <option value="">すべて</option>

          <option
            v-for="item in availableSalesAreas"
            :key="item"
            :value="item"
          >
            {{ item }}
          </option>
        </select>
      </div>

      <!-- 住所 -->
      <div class="company-search-filter-field">
        <label for="filter-address">
          住所
        </label>

        <input
          id="filter-address"
          type="text"
          :value="filters.address"
          placeholder="住所を入力"
          @input="
            updateFilter('address', $event)
          "
        />
      </div>

      <!-- 対外・閉鎖・高齢・一括操作 -->
      <div class="company-search-exclusions">

        <!-- 対外 -->
        <label class="company-search-exclusion-label">
          対外以外

          <input
            type="checkbox"
            class="company-search-exclusion-checkbox"
            :checked="filters.exclude_external"
            title="対外を除外"
            @change="
              updateFilter('exclude_external', $event)
            "
          />
        </label>

        <!-- 閉鎖 -->
        <label class="company-search-exclusion-label">
          閉鎖以外

          <input
            type="checkbox"
            class="company-search-exclusion-checkbox"
            :checked="filters.exclude_closed"
            title="閉鎖を除外"
            @change="
              updateFilter('exclude_closed', $event)
            "
          />
        </label>

        <!-- 高齢 -->
        <label class="company-search-exclusion-label">
          高齢以外

          <input
            type="checkbox"
            class="company-search-exclusion-checkbox"
            :checked="filters.exclude_elderly"
            title="高齢を除外"
            @change="
              updateFilter('exclude_elderly', $event)
            "
          />
        </label>

        <!-- 全チェック -->
        <button
          type="button"
          class="company-search-exclusion-button check-all"
          title="5項目すべてにチェック"
          aria-label="5項目すべてにチェック"
          @click="setExclusions(true)"
        >
          <Circle
            :size="18"
            aria-hidden="true"
          />
        </button>

        <!-- 全チェック解除 -->
        <button
          type="button"
          class="company-search-exclusion-button uncheck-all"
          title="5項目すべてのチェックを解除"
          aria-label="5項目すべてのチェックを解除"
          @click="setExclusions(false)"
        >
          <X
            :size="18"
            aria-hidden="true"
          />
        </button>

      </div>

      <!-- 検索条件クリア -->
      <div class="company-search-filter-actions">
        <button
          type="button"
          @click="emit('clear-filters')"
        >
          クリア
        </button>
      </div>

    </div>
  </section>
</template>
