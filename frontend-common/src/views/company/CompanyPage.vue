<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import {
  getCompanies,
  getCompany,
} from "../../data/adminApi";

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

type ApiRecord = Record<string, unknown> & {
  id: string | number;
};

interface CompanyListResponse {
  companies: ApiRecord[];
  software: ApiRecord[];
}

interface CompanyDetailResponse {
  company: ApiRecord;
  contacts: ApiRecord[];
  deliveries: ApiRecord[];
  deliveryCategories: ApiRecord[];
  legacyRecords: ApiRecord[];
  visits: ApiRecord[];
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

// App.vueから指定された会社を選択
watch(
  () => props.initialCompanyId,
  (companyId) => {
    if (
      companyId &&
      companies.value.some(
        (company) => company.id === companyId
      )
    ) {
      selectedCompanyId.value = companyId;
    }
  }
);

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function numberValue(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const converted = Number(value);

    return Number.isFinite(converted)
      ? converted
      : undefined;
  }

  return undefined;
}

function booleanValue(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

// FirestoreとPostgreSQLの日付形式を統一
function normalizeDate(value: unknown): unknown {
  if (value === null || value === undefined || value === "") {
    return value;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? value
      : value.toISOString();
  }

  if (typeof value === "object") {
    const item = value as Record<string, unknown>;

    if (typeof item.toDate === "function") {
      const date = (item.toDate as () => Date)();

      return Number.isNaN(date.getTime())
        ? value
        : date.toISOString();
    }

    const seconds =
      typeof item._seconds === "number"
        ? item._seconds
        : typeof item.seconds === "number"
          ? item.seconds
          : undefined;

    const nanoseconds =
      typeof item._nanoseconds === "number"
        ? item._nanoseconds
        : typeof item.nanoseconds === "number"
          ? item.nanoseconds
          : 0;

    if (seconds !== undefined) {
      const date = new Date(
        seconds * 1000 + nanoseconds / 1000000
      );

      return Number.isNaN(date.getTime())
        ? value
        : date.toISOString();
    }
  }

  return value;
}

function dateValue(value: unknown): number {
  const normalized = normalizeDate(value);

  if (!normalized) return 0;

  if (typeof normalized === "string") {
    const timestamp = new Date(normalized).getTime();

    return Number.isNaN(timestamp) ? 0 : timestamp;
  }

  return 0;
}

function normalizeCompanyData(
  data: ApiRecord
): Record<string, unknown> {
  return {
    ...data,
    id: String(data.id),

    software_id:
      data.software_id == null
        ? data.software_id
        : String(data.software_id),

    software_start_date: normalizeDate(
      data.software_start_date
    ),

    software_end_date: normalizeDate(
      data.software_end_date
    ),
  };
}

async function loadCompanies(): Promise<void> {
  loadingCompanies.value = true;
  errorMessage.value = "";

  try {
    const response =
      await getCompanies<CompanyListResponse>();

    companies.value = response.companies
      .map((item) => ({
        id: String(item.id),
        data: normalizeCompanyData(item),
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

    softwareMasters.value = response.software.map(
      (item) => ({
        id: String(item.id),
        name_short: stringValue(item.name_short),
      })
    );

    const requestedCompany = companies.value.find(
      (company) => company.id === String(props.initialCompanyId)
    );

    selectedCompanyId.value = requestedCompany?.id ?? "";

    if (!requestedCompany) {
      errorMessage.value = "指定された会社が見つかりませんでした。";
    }

  } catch (error) {
    console.error(
      "会社一覧・ソフトウェアマスター取得エラー:",
      error
    );

    errorMessage.value =
      "会社一覧を読み込めませんでした。";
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
    const response =
      await getCompany<CompanyDetailResponse>(companyId);

    contacts.value = response.contacts.map((item) => ({
      id: String(item.id),
      name: stringValue(item.name),
      role: stringValue(item.role),
      mobile: stringValue(item.mobile) ?? null,
    }));

    deliveries.value = response.deliveries.map((item) => ({
      id: String(item.id),

      category_id:
        item.category_id == null
          ? undefined
          : String(item.category_id),

      delivery_date: normalizeDate(item.delivery_date),
      start_date: normalizeDate(item.start_date),
      end_date: normalizeDate(item.end_date),

      years: numberValue(item.years),
      amount: numberValue(item.amount),

      has_maintenance: booleanValue(
        item.has_maintenance
      ),
    }));

    deliveryCategories.value =
      response.deliveryCategories.map((item) => ({
        id: String(item.id),

        category_name: stringValue(item.category_name),

        show_delivery_date: booleanValue(
          item.show_delivery_date
        ),

        show_start_date: booleanValue(
          item.show_start_date
        ),

        show_end_date: booleanValue(
          item.show_end_date
        ),

        show_years: booleanValue(item.show_years),
        show_amount: booleanValue(item.show_amount),

        show_has_maintenance: booleanValue(
          item.show_has_maintenance
        ),
      }));

    legacyRecords.value =
      response.legacyRecords.map((item) => ({
        id: String(item.id),

        hardware_text: stringValue(item.hardware_text),
        pc_text: stringValue(item.pc_text),
        printer_text: stringValue(item.printer_text),
        soft_text: stringValue(item.soft_text),
        internet: stringValue(item.internet),
        virus_soft: stringValue(item.virus_soft),
        houshou: stringValue(item.hoshou),
        webupdate: stringValue(item.webupdate),
      }));

    visits.value = response.visits
      .map((item) => ({
        id: String(item.id),

        date: normalizeDate(item.date),

        title: stringValue(item.title),
        category: stringValue(item.category),
        history_type: stringValue(item.history_type),
        user_name: stringValue(item.user_name),
        content: stringValue(item.content),

        updated_at: normalizeDate(item.updated_at),
        deleted_at: normalizeDate(item.deleted_at),
      }))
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