
<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from "vue";
import "./AdminPage.css";

type AdminTab =
  | "employee"
  | "salesArea"
  | "software"
  | "deliveryCategories";

const activeTab = ref<AdminTab>("employee");

const EmployeeView = defineAsyncComponent(
  () => import("./employee/Employee.vue")
);

const SalesAreaView = defineAsyncComponent(
  () => import("./salesArea/SalesArea.vue")
);

const SoftwareView = defineAsyncComponent(
  () => import("./software/Software.vue")
);

const DeliveryView = defineAsyncComponent(
  () => import("./delivery/Delivery.vue")
);

const activeComponent = computed(() => {
  switch (activeTab.value) {
    case "employee":
      return EmployeeView;
    case "salesArea":
      return SalesAreaView;
    case "software":
      return SoftwareView;
    case "deliveryCategories":
      return DeliveryView;
    default:
      return null;
  }
});

const tabs: {
  id: AdminTab;
  label: string;
}[] = [
  { id: "employee", label: "社員管理" },
  { id: "salesArea", label: "営業地区割" },
  { id: "software", label: "ソフトウェア" },
  { id: "deliveryCategories", label: "納品分類" },
];
</script>

<template>
  <section class="admin-page">
    <nav class="admin-tabs" aria-label="管理者用メニュー" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        class="admin-tab"
        :class="{ active: activeTab === tab.id }"
        :aria-selected="activeTab === tab.id"
        role="tab"
        @click="activeTab = tab.id"
      >
        <svg
          v-if="tab.id === 'employee'"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>

        <svg
          v-else-if="tab.id === 'salesArea'"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z" />
          <path d="M9 3v15" />
          <path d="M15 6v15" />
        </svg>

        <svg
          v-else-if="tab.id === 'software'"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M7 8h10" />
          <path d="M7 12h6" />
          <path d="M7 16h4" />
        </svg>

        <svg
          v-else
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M21 8a2 2 0 0 0-2-2h-3l-2-3H8L6 6H3a2 2 0 0 0-2 2v11h20V8Z" />
          <path d="M9 13h6" />
          <path d="m12 10 3 3-3 3" />
        </svg>

        <span>{{ tab.label }}</span>
      </button>
    </nav>

    <div class="admin-content" role="tabpanel">
      <template v-if="activeComponent">
        <KeepAlive>
          <component :is="activeComponent" />
        </KeepAlive>
      </template>

      <div
        v-else
        class="admin-coming-soon"
      >
        <h2>
          {{ tabs.find((tab) => tab.id === activeTab)?.label }}
        </h2>
        <p>この管理画面は準備中です。</p>
      </div>
    </div>
  </section>
</template>
