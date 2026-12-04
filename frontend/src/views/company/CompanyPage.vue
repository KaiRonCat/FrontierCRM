
<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import {
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";

import { db } from "../../firebase";
import "./CompanyPage.css";

import BasicInfo from "./basic/BasicInfo.vue";
import Contacts from "./contacts/Contacts.vue";
import Deliveries from "./deliveries/Deliveries.vue";
import LegacyInfo from "./legacy/LegacyInfo.vue";
import VisitHistory from "./visits/VisitHistory.vue";

type CompanyTab =
  | "basic"
  | "contacts"
  | "deliveries"
  | "legacy"
  | "visits";

const props = defineProps<{
  initialCompanyId?: string;
  activeTab?: CompanyTab;
}>();

const emit = defineEmits<{
  (event: "update:activeTab", value: CompanyTab): void;
}>();

interface Company {
  id: string;
  data: Record<string, unknown>;
}

interface SoftwareMaster {
  id: string;
  name_short?: string;
}

interface Contact {
  id: string;
  name?: string;
  role?: string;
  mobile?: string | null;
}

interface Delivery {
  id: string;
  category_id?: string;
  delivery_date?: unknown;
  start_date?: unknown;
  end_date?: unknown;
  years?: number;
  amount?: number;
  has_maintenance?: boolean;
}

interface DeliveryCategory {
  id: string;
  category_name?: string;
  show_delivery_date?: boolean;
  show_start_date?: boolean;
  show_end_date?: boolean;
  show_years?: boolean;
  show_amount?: boolean;
  show_has_maintenance?: boolean;
}

interface LegacyRecord {
  id: string;
  hardware_text?: string;
  pc_text?: string;
  printer_text?: string;
  soft_text?: string;
  internet?: string;
  virus_soft?: string;
  houshou?: string;
  webupdate?: string;
}

interface VisitRecord {
  id: string;
  date?: unknown;
  title?: string;
  category?: string;
  history_type?: string;
  user_name?: string;
  content?: string;
  updated_at?: unknown;
  deleted_at?: unknown;
}

const companies = ref<Company[]>([]);
const selectedCompanyId = ref("");
const activeTab = ref<CompanyTab>("basic");

const softwareMasters = ref<SoftwareMaster[]>([]);
const contacts = ref<Contact[]>([]);
const deliveries = ref<Delivery[]>([]);
const deliveryCategories = ref<DeliveryCategory[]>([]);
const legacyRecords = ref<LegacyRecord[]>([]);
const visits = ref<VisitRecord[]>([]);

const loadingCompanies = ref(false);
const loadingDetails = ref(false);
const errorMessage = ref("");

const selectedCompany = computed(
  () =>
    companies.value.find(
      (company) => company.id === selectedCompanyId.value
    ) ?? null
);

const tabs: {
  id: CompanyTab;
  label: string;
}[] = [
  { id: "basic", label: "基本情報" },
  { id: "contacts", label: "担当者" },
  { id: "deliveries", label: "納品物" },
  { id: "legacy", label: "旧システム情報" },
  { id: "visits", label: "訪問・作業履歴" },
];

function isValidCompanyTab(value: unknown): value is CompanyTab {
  return (
    value === "basic" ||
    value === "contacts" ||
    value === "deliveries" ||
    value === "legacy" ||
    value === "visits"
  );
}

// App.vueから復元された選択タブを反映
watch(
  () => props.activeTab,
  (value) => {
    if (isValidCompanyTab(value)) {
      activeTab.value = value;
    }
  },
  { immediate: true }
);

// 会社詳細画面でのタブ変更をApp.vueへ通知
watch(activeTab, (value) => {
  emit("update:activeTab", value);
});

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function numberValue(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function booleanValue(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function dateValue(value: unknown): number {
  if (!value) return 0;

  if (value instanceof Date) {
    return value.getTime();
  }

  if (typeof value === "object") {
    const item = value as Record<string, unknown>;

    if (typeof item.toDate === "function") {
      return (item.toDate as () => Date)().getTime();
    }

    if (typeof item._seconds === "number") {
      return item._seconds * 1000;
    }
  }

  if (typeof value === "string") {
    const timestamp = new Date(value).getTime();
    return Number.isNaN(timestamp) ? 0 : timestamp;
  }

  return 0;
}

async function loadCompanies(): Promise<void> {
  loadingCompanies.value = true;
  errorMessage.value = "";

  try {
    const [companySnapshot, softwareSnapshot] = await Promise.all([
      getDocs(collection(db, "companies")),
      getDocs(collection(db, "software")),
    ]);

    companies.value = companySnapshot.docs
      .map((item) => ({
        id: item.id,
        data: item.data() as Record<string, unknown>,
      }))
      .filter(
        (company) => typeof company.data.name === "string"
      )
      .sort((a, b) =>
        String(a.data.name).localeCompare(
          String(b.data.name),
          "ja"
        )
      );

    softwareMasters.value = softwareSnapshot.docs.map((item) => {
      const data = item.data();

      return {
        id: item.id,
        name_short: stringValue(data.name_short),
      };
    });

    if (companies.value.length > 0) {
      const requestedCompany = companies.value.find(
        (company) => company.id === props.initialCompanyId
      );

      selectedCompanyId.value =
        requestedCompany?.id ?? companies.value[0].id;
    }
  } catch (error) {
    console.error("会社一覧・ソフトウェアマスター取得エラー:", error);
    errorMessage.value = "会社一覧を読み込めませんでした。";
  } finally {
    loadingCompanies.value = false;
  }
}

async function loadCompanyDetails(
  companyId: string
): Promise<void> {
  if (!companyId) return;

  loadingDetails.value = true;
  errorMessage.value = "";

  contacts.value = [];
  deliveries.value = [];
  deliveryCategories.value = [];
  legacyRecords.value = [];
  visits.value = [];

  try {
    const [
      contactSnapshot,
      deliverySnapshot,
      categorySnapshot,
      legacySnapshot,
      visitSnapshot,
    ] = await Promise.all([
      getDocs(
        query(
          collection(db, "company_contacts"),
          where("company_id", "==", companyId)
        )
      ),
      getDocs(
        query(
          collection(db, "company_deliveries"),
          where("company_id", "==", companyId)
        )
      ),
      getDocs(
        collection(db, "delivery_categories")
      ),
      getDocs(
        query(
          collection(db, "company_legacy_data"),
          where("company_id", "==", companyId)
        )
      ),
      getDocs(
        query(
          collection(db, "visit_history"),
          where("company_id", "==", companyId)
        )
      ),
    ]);

    contacts.value = contactSnapshot.docs.map((item) => {
      const data = item.data();

      return {
        id: item.id,
        name: stringValue(data.name),
        role: stringValue(data.role),
        mobile: stringValue(data.mobile) ?? null,
      };
    });

    deliveries.value = deliverySnapshot.docs.map((item) => {
      const data = item.data();

      return {
        id: item.id,
        category_id: stringValue(data.category_id),
        delivery_date: data.delivery_date,
        start_date: data.start_date,
        end_date: data.end_date,
        years: numberValue(data.years),
        amount: numberValue(data.amount),
        has_maintenance: booleanValue(data.has_maintenance),
      };
    });

    deliveryCategories.value = categorySnapshot.docs.map((item) => {
      const data = item.data();

      return {
        id: item.id,
        category_name: stringValue(data.category_name),
        show_delivery_date: booleanValue(data.show_delivery_date),
        show_start_date: booleanValue(data.show_start_date),
        show_end_date: booleanValue(data.show_end_date),
        show_years: booleanValue(data.show_years),
        show_amount: booleanValue(data.show_amount),
        show_has_maintenance: booleanValue(
          data.show_has_maintenance
        ),
      };
    });

    legacyRecords.value = legacySnapshot.docs.map((item) => {
      const data = item.data();

      return {
        id: item.id,
        hardware_text: stringValue(data.hardware_text),
        pc_text: stringValue(data.pc_text),
        printer_text: stringValue(data.printer_text),
        soft_text: stringValue(data.soft_text),
        internet: stringValue(data.internet),
        virus_soft: stringValue(data.virus_soft),
        houshou: stringValue(data.houshou),
        webupdate: stringValue(data.webupdate),
      };
    });

    visits.value = visitSnapshot.docs
      .map((item) => {
        const data = item.data();

        return {
          id: item.id,
          date: data.date,
          title: stringValue(data.title),
          category: stringValue(data.category),
          history_type: stringValue(data.history_type),
          user_name: stringValue(data.user_name),
          content: stringValue(data.content),
          updated_at: data.updated_at,
          deleted_at: data.deleted_at,
        };
      })
      .sort(
        (a, b) => dateValue(b.date) - dateValue(a.date)
      );
  } catch (error) {
    console.error("会社詳細取得エラー:", error);
    errorMessage.value =
      "会社に関連する情報を読み込めませんでした。";
  } finally {
    loadingDetails.value = false;
  }
}

watch(selectedCompanyId, (companyId) => {
  if (companyId) {
    loadCompanyDetails(companyId);
  }
});

onMounted(() => {
  loadCompanies();
});
</script>

<template>
  <section class="company-page">
    <p v-if="loadingCompanies" class="company-message">
      会社情報を読み込んでいます...
    </p>

    <p v-else-if="errorMessage" class="company-error">
      {{ errorMessage }}
    </p>

    <p
      v-else-if="companies.length === 0"
      class="company-message"
    >
      登録されている会社がありません。
    </p>

    <template v-else-if="selectedCompany">
      <header class="company-header">
        <div>
          <h2>{{ selectedCompany.data.name }}</h2>

          <p v-if="selectedCompany.data.kana">
            {{ selectedCompany.data.kana }}
          </p>
        </div>
      </header>

      <nav class="company-tabs" aria-label="会社詳細メニュー">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          class="company-tab"
          :class="{ active: activeTab === tab.id }"
          @click="activeTab = tab.id"
        >
          {{ tab.label }}
        </button>
      </nav>

      <div v-if="loadingDetails" class="company-message">
        会社の詳細情報を読み込んでいます...
      </div>

      <div v-else class="company-content">
        <p v-if="errorMessage" class="company-error">
          {{ errorMessage }}
        </p>

        <template v-else>
          <BasicInfo
            v-if="activeTab === 'basic'"
            :company-data="selectedCompany.data"
            :software-masters="softwareMasters"
          />

          <Contacts
            v-else-if="activeTab === 'contacts'"
            :contacts="contacts"
          />

          <Deliveries
            v-else-if="activeTab === 'deliveries'"
            :deliveries="deliveries"
            :categories="deliveryCategories"
          />

          <LegacyInfo
            v-else-if="activeTab === 'legacy'"
            :records="legacyRecords"
          />

          <VisitHistory
            v-else-if="activeTab === 'visits'"
            :visits="visits"
          />
        </template>
      </div>
    </template>
  </section>
</template>
