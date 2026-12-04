
<script setup lang="ts">
import { ref } from "vue";

defineProps<{
  currentPage: string;
}>();

const emit = defineEmits<{
  (event: "select", page: string): void;
}>();

const isCollapsed = ref(true);

function toggleMenu() {
  isCollapsed.value = !isCollapsed.value;
}

function selectPage(page: string) {
  isCollapsed.value = true;
  emit("select", page);
}
</script>

<template>
  <aside
    class="side-menu"
    :class="{ 'is-collapsed': isCollapsed }"
  >
    <div class="side-menu-header">
      <button
        type="button"
        class="menu-toggle"
        title="メニューを開閉"
        aria-label="メニューを開閉"
        :aria-expanded="!isCollapsed"
        @click="toggleMenu"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M4 6h16" />
          <path d="M4 12h16" />
          <path d="M4 18h16" />
        </svg>
      </button>

      <h2 v-if="!isCollapsed">メニュー</h2>
    </div>

    <nav class="menu-list">
      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'dashboard' }"
        title="ダッシュボード"
        @click="selectPage('dashboard')"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m3 10 9-7 9 7" />
          <path d="M5 9v12h14V9" />
          <path d="M9 21v-8h6v8" />
        </svg>
        <span v-if="!isCollapsed">Dashboard</span>
      </button>

      <div v-if="!isCollapsed" class="menu-section">業務管理</div>

      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'customers' }"
        title="会社検索"
        @click="selectPage('customers')"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="10" cy="7" r="4" />
          <path d="M20 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M17 3.13a4 4 0 0 1 0 7.75" />
        </svg>
        <span v-if="!isCollapsed">会社検索</span>
      </button>

      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'sales' }"
        title="会社詳細"
        @click="selectPage('sales')"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="7" width="18" height="13" rx="2" />
          <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          <path d="M3 12h18" />
          <path d="M10 12v2h4v-2" />
        </svg>
        <span v-if="!isCollapsed">会社詳細</span>
      </button>

      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'contracts' }"
        title="契約管理"
        @click="selectPage('contracts')"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M8 13h8" />
          <path d="M8 17h8" />
        </svg>
        <span v-if="!isCollapsed">契約管理</span>
      </button>

      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'products' }"
        title="製品管理"
        @click="selectPage('products')"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m12 3 9 5-9 5-9-5 9-5Z" />
          <path d="m3 8 9 5 9-5" />
          <path d="M3 8v9l9 5 9-5V8" />
          <path d="M12 13v9" />
        </svg>
        <span v-if="!isCollapsed">製品管理</span>
      </button>

      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'maintenance' }"
        title="保守管理"
        @click="selectPage('maintenance')"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 12l-2-2 2.7-3.7Z" />
        </svg>
        <span v-if="!isCollapsed">保守管理</span>
      </button>

      <div v-if="!isCollapsed" class="menu-section">グループウェア</div>

      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'schedule' }"
        title="スケジュール"
        @click="selectPage('schedule')"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4" />
          <path d="M8 3v4" />
          <path d="M3 10h18" />
        </svg>
        <span v-if="!isCollapsed">スケジュール</span>
      </button>

      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'todo' }"
        title="ToDo"
        @click="selectPage('todo')"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M9 11l2 2 4-4" />
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M9 3h6" />
        </svg>
        <span v-if="!isCollapsed">ToDo</span>
      </button>

      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'notices' }"
        title="お知らせ"
        @click="selectPage('notices')"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>
        <span v-if="!isCollapsed">お知らせ</span>
      </button>

      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'shared' }"
        title="共有情報"
        @click="selectPage('shared')"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="m8.7 10.7 6.6-4.4" />
          <path d="m8.7 13.3 6.6 4.4" />
        </svg>
        <span v-if="!isCollapsed">共有情報</span>
      </button>
    </nav>
  </aside>
</template>

<style scoped src="./SideMenu.css"></style>
