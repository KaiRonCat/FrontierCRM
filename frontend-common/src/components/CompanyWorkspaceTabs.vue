<script setup lang="ts">
import { X } from "@lucide/vue";

import type {
  CompanyWorkspaceTab,
} from "../composables/useCompanyTabs";

import "../styles/CompanyWorkspaceTabs.css";

defineProps<{
  currentPage: string;
  companyTabs: CompanyWorkspaceTab[];
  activeCompanyTabId: string | null;
}>();

const emit = defineEmits<{
  (e: "select-search"): void;
  (e: "select-company", companyId: string): void;
  (e: "close-company", companyId: string): void;
  (e: "close-all"): void;
}>();
</script>

<template>
  <div
    v-if="
      currentPage === 'customers' ||
      currentPage === 'sales'
    "
    class="company-workspace-tabs"
  >
    <!-- 検索一覧固定タブ -->
    <button
      type="button"
      class="workspace-tab search-workspace-tab"
      :class="{ active: currentPage === 'customers' }"
      @click="emit('select-search')"
    >
      検索一覧
    </button>

    <!-- 会社詳細タブ一覧 -->
    <div class="company-tabs-list">
      <div
        v-for="tab in companyTabs"
        :key="tab.id"
        class="workspace-tab company-workspace-tab"
        :class="{
          active:
            currentPage === 'sales' &&
            activeCompanyTabId === tab.id
        }"
        role="tab"
        :aria-selected="
          currentPage === 'sales' &&
          activeCompanyTabId === tab.id
        "
        tabindex="0"
        @click="emit('select-company', tab.id)"
        @keydown.enter.self="emit('select-company', tab.id)"
      >
        <span
          class="company-tab-name"
          :title="tab.name"
        >
          {{ tab.name }}
        </span>

        <!-- 会社タブを閉じる -->
        <button
          type="button"
          class="company-tab-close"
          :aria-label="`${tab.name}のタブを閉じる`"
          title="タブを閉じる"
          @click.stop="emit('close-company', tab.id)"
        >
          <X
            :size="14"
            aria-hidden="true"
          />
        </button>
      </div>
    </div>

    <!-- 会社詳細タブをすべて閉じる -->
    <button
      v-if="companyTabs.length > 0"
      type="button"
      class="company-tabs-close-all"
      title="会社詳細タブをすべて閉じる"
      @click="emit('close-all')"
    >
      <X
        :size="16"
        aria-hidden="true"
      />

      <span>すべて閉じる</span>
    </button>
  </div>
</template>
