<script setup lang="ts">
import { ref } from "vue";

// Lucideアイコン
import {
  Menu,             // ハンバーガーメニュー
  House,            // ダッシュボード
  Users,            // 会社検索
  BriefcaseBusiness, // 会社詳細
  FileText,         // 契約管理
  Package,          // 製品管理
  Wrench,           // 保守管理
  Calendar,         // スケジュール
  ClipboardCheck,   // ToDo
  Bell,             // お知らせ
  Share2,           // 共有情報
} from "@lucide/vue";

defineProps<{
  currentPage: string;
}>();

const emit = defineEmits<{
  (event: "select", page: string): void;
}>();

// 初期状態はメニューを閉じる
const isCollapsed = ref(true);

// ハンバーガーメニューの開閉
function toggleMenu() {
  isCollapsed.value = !isCollapsed.value;
}

// メニュー選択後に自動的に閉じる
function selectPage(page: string) {
  emit("select", page);
  isCollapsed.value = true;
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
        <!-- アイコン：ハンバーガーメニュー -->
        <Menu
          :size="22"
          aria-hidden="true"
        />
      </button>

      <h2 v-if="!isCollapsed">メニュー</h2>
    </div>

    <nav class="menu-list">
      <!-- ダッシュボード -->
      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'dashboard' }"
        title="ダッシュボード"
        @click="selectPage('dashboard')"
      >
        <!-- アイコン：ダッシュボード -->
        <House
          :size="20"
          aria-hidden="true"
        />

        <span v-if="!isCollapsed">Dashboard</span>
      </button>

      <div v-if="!isCollapsed" class="menu-section">
        業務管理
      </div>

      <!-- 会社検索 -->
      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'customers' }"
        title="会社検索"
        @click="selectPage('customers')"
      >
        <!-- アイコン：会社検索 -->
        <Users
          :size="20"
          aria-hidden="true"
        />

        <span v-if="!isCollapsed">会社検索</span>
      </button>

      <!-- 会社詳細 -->
      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'sales' }"
        title="会社詳細"
        @click="selectPage('sales')"
      >
        <!-- アイコン：会社詳細 -->
        <BriefcaseBusiness
          :size="20"
          aria-hidden="true"
        />

        <span v-if="!isCollapsed">会社詳細</span>
      </button>

      <!-- 契約管理 -->
      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'contracts' }"
        title="契約管理"
        @click="selectPage('contracts')"
      >
        <!-- アイコン：契約管理 -->
        <FileText
          :size="20"
          aria-hidden="true"
        />

        <span v-if="!isCollapsed">契約管理</span>
      </button>

      <!-- 製品管理 -->
      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'products' }"
        title="製品管理"
        @click="selectPage('products')"
      >
        <!-- アイコン：製品管理 -->
        <Package
          :size="20"
          aria-hidden="true"
        />

        <span v-if="!isCollapsed">製品管理</span>
      </button>

      <!-- 保守管理 -->
      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'maintenance' }"
        title="保守管理"
        @click="selectPage('maintenance')"
      >
        <!-- アイコン：保守管理 -->
        <Wrench
          :size="20"
          aria-hidden="true"
        />

        <span v-if="!isCollapsed">保守管理</span>
      </button>

      <div v-if="!isCollapsed" class="menu-section">
        グループウェア
      </div>

      <!-- スケジュール -->
      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'schedule' }"
        title="スケジュール"
        @click="selectPage('schedule')"
      >
        <!-- アイコン：スケジュール -->
        <Calendar
          :size="20"
          aria-hidden="true"
        />

        <span v-if="!isCollapsed">スケジュール</span>
      </button>

      <!-- ToDo -->
      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'todo' }"
        title="ToDo"
        @click="selectPage('todo')"
      >
        <!-- アイコン：ToDo -->
        <ClipboardCheck
          :size="20"
          aria-hidden="true"
        />

        <span v-if="!isCollapsed">ToDo</span>
      </button>

      <!-- お知らせ -->
      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'notices' }"
        title="お知らせ"
        @click="selectPage('notices')"
      >
        <!-- アイコン：お知らせ -->
        <Bell
          :size="20"
          aria-hidden="true"
        />

        <span v-if="!isCollapsed">お知らせ</span>
      </button>

      <!-- 共有情報 -->
      <button
        type="button"
        class="menu-item"
        :class="{ active: currentPage === 'shared' }"
        title="共有情報"
        @click="selectPage('shared')"
      >
        <!-- アイコン：共有情報 -->
        <Share2
          :size="20"
          aria-hidden="true"
        />

        <span v-if="!isCollapsed">共有情報</span>
      </button>
    </nav>
  </aside>
</template>

<style scoped src="./SideMenu.css"></style>