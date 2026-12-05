<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from "vue";

// Lucideアイコン
import {
  Users,     // 社員管理
  Map,       // 営業地区割
  AppWindow, // ソフトウェア
  Package,   // 納品分類
  Ellipsis,  // その他
} from "@lucide/vue";

import "./AdminPage.css";

type AdminTab =
  | "employee"
  | "salesArea"
  | "software"
  | "deliveryCategories"
  | "other";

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

const DealerMasterView = defineAsyncComponent(
  () => import("./dealerMaster/DealerMaster.vue")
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
    case "other":
      return DealerMasterView;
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
  { id: "other", label: "その他" },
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
        <!-- アイコン：社員管理 -->
        <Users
          v-if="tab.id === 'employee'"
          :size="20"
          aria-hidden="true"
        />

        <!-- アイコン：営業地区割 -->
        <Map
          v-else-if="tab.id === 'salesArea'"
          :size="20"
          aria-hidden="true"
        />

        <!-- アイコン：ソフトウェア -->
        <AppWindow
          v-else-if="tab.id === 'software'"
          :size="20"
          aria-hidden="true"
        />

        <!-- アイコン：納品分類 -->
        <Package
          v-else-if="tab.id === 'deliveryCategories'"
          :size="20"
          aria-hidden="true"
        />

        <!-- アイコン：その他 -->
        <Ellipsis
          v-else-if="tab.id === 'other'"
          :size="20"
          aria-hidden="true"
        />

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