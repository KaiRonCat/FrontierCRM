<script setup lang="ts">
import {
  computed,
  onMounted,
  ref,
  watch,
} from "vue";

import { getAuth } from "firebase/auth";

import {
  getCompany,
  getVisitHistoryOptions,
  createVisitHistory,
  updateVisitHistory,
  deleteVisitHistory,
} from "../../data/adminApi";

import type {
  VisitHistoryInput,
  VisitHistoryRecord,
  VisitHistoryStaff,
} from "../../data/adminApi";

import type {
  CompanyHeaderFields,
  CompanyHeaderField,
  CompanyHeaderOptions,
  SoftwareMaster,
} from "../../composables/useCompanyHeader";

import {
  updateCustomerField,
  getCustomerField,
  normalizeCustomerDate,
  getNewDeliveryIds,
  customerChanges,
} from "../../composables/useCustomerInfo";

import "./CompanyPage.css";

import BasicInfo from "./basic/BasicInfo.vue";
import Contacts from "./contacts/Contacts.vue";
import Deliveries from "./deliveries/Deliveries.vue";
import DeliveryDetails from "./deliveries/DeliveryDetails.vue";
import LegacyInfo from "./legacy/LegacyInfo.vue";
import VisitHistory from "./visits/VisitHistory.vue";
import CompanyFiles from "./CompanyFiles.vue";

import GoogleCalendarModal from "../../components/GoogleCalendarModal.vue";

type CompanyTab =
  | "basic"
  | "contacts"
  | "deliveries"
  | "legacy"
  | "visits";

type DetailTab = "basic" | "contacts";

type CustomerValue = string | boolean | null;

const props = defineProps<{
  initialCompanyId?: string;
  activeTab?: CompanyTab;
  companyFields: CompanyHeaderFields | null;
  companyOptions: CompanyHeaderOptions;
  softwareMaster: SoftwareMaster[];
  companyContractAuto: boolean;
  companyDisabled: boolean;
}>();

const emit = defineEmits<{
  (
    event: "update:activeTab",
    value: CompanyTab
  ): void;

  (
    event: "update-company-field",
    field: CompanyHeaderField,
    value: string
  ): void;
}>();

interface Company {
  id: string;
  data: Record<string, unknown>;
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
  years?: number | string;
  amount?: number | string;
  has_maintenance?: boolean | null;
  field_values?: Record<string, CustomerValue>;
}

interface FieldSetting {
  type: string;
  label: string;
  enabled: boolean;
  required: boolean;
  sort_no: number;
  options: string[];
}

interface DeliveryCategory {
  id: string;
  category_name: string;
  sort_no?: number;
  show_delivery_date?: boolean;
  show_start_date?: boolean;
  show_end_date?: boolean;
  show_years?: boolean;
  show_amount?: boolean;
  show_has_maintenance?: boolean;
  field_settings?: Record<string, FieldSetting>;
}

interface LegacyRecord {
  id: string;
  hardware_text?: string;
  pc_text?: string;
  printer_text?: string;
  soft_text?: string;
  internet?: string;
  virus_soft?: string;
  hoshou?: string;
  webupdate?: string;
}

type ContactField =
  | "name"
  | "role"
  | "mobile";

type DeliveryField =
  | "delivery_date"
  | "start_date"
  | "end_date"
  | "years"
  | "amount"
  | "has_maintenance";

type LegacyField =
  | "hardware_text"
  | "pc_text"
  | "printer_text"
  | "soft_text"
  | "internet"
  | "virus_soft"
  | "hoshou"
  | "webupdate";

interface VisitRecord {
  id: string;
  date?: unknown;
  title?: string;
  category?: string;
  history_type?: string;
  user_id?: string | number | null;
  user_name?: string;
  content?: string;
  updated_at?: unknown;
  deleted_at?: unknown;
}

type ApiRecord =
  Record<string, unknown> & {
    id: string | number;
  };

interface CompanyDetailResponse {
  company: ApiRecord;
  contacts: ApiRecord[];
  deliveries: ApiRecord[];
  deliveryCategories: ApiRecord[];
  legacyRecords: ApiRecord[];
  visits: ApiRecord[];
}

// 選択中の会社情報
const selectedCompany =
  ref<Company | null>(null);

// 基本情報・顧客情報の切り替え
const activeTab =
  ref<DetailTab>("basic");

// 会社関連情報
const contacts = ref<Contact[]>([]);

const deliveries = ref<Delivery[]>([]);

const deliveryCategories =
  ref<DeliveryCategory[]>([]);

const legacyRecords =
  ref<LegacyRecord[]>([]);

const visits = ref<VisitRecord[]>([]);

// 顧客備考
const customerNote = ref("");

// 納品明細コンポーネントの再生成用
const deliveryDetailsKey = ref(0);

// 納品項目と既存カラムの対応
const deliveryFieldColumns:
  Record<string, DeliveryField> = {
    field_02: "delivery_date",
    field_07: "start_date",
    field_08: "years",
    field_09: "end_date",
    field_12: "amount",
    field_13: "has_maintenance",
  };

// 整備ソフトの納品情報
const maintenanceSoftwareDeliveries =
  computed(() => {
    const categoryIds = new Set(
      deliveryCategories.value
        .filter(
          (category) =>
            category.category_name ===
            "整備ソフト"
        )
        .map(
          (category) => category.id
        )
    );

    return deliveries.value.filter(
      (delivery) =>
        delivery.category_id !== undefined &&
        categoryIds.has(delivery.category_id)
    );
  });

// 整備ソフトの納品情報が存在するか
const hasMaintenanceSoftware =
  computed(
    () =>
      maintenanceSoftwareDeliveries.value.length > 0
  );

// 訪問履歴コンポーネント
const visitHistoryRef =
  ref<InstanceType<typeof VisitHistory> | null>(
    null
  );

// 訪問履歴の選択肢
const visitStaff =
  ref<VisitHistoryStaff[]>([]);

const visitCategories =
  ref<string[]>([]);

const currentVisitUserId =
  ref<string | null>(null);

// 訪問履歴の保存状態
const visitSaving = ref(false);

const visitOptionsLoading = ref(false);

const visitErrorMessage = ref("");

// Googleカレンダー予定登録
const calendarOpen = ref(false);

const calendarCompanyNames =
  ref<string[]>([]);

const calendarUserEmail = ref("");

// 読み込み状態
const loadingDetails = ref(false);
const errorMessage = ref("");

// 古い通信結果の反映を防止
let loadRequestId = 0;

// 内部タブ
const tabs: {
  id: DetailTab;
  label: string;
}[] = [
  {
    id: "basic",
    label: "基本情報",
  },
  {
    id: "contacts",
    label: "顧客情報",
  },
];

// 既存のタブ設定との互換性を維持
function normalizeTab(
  value: unknown
): DetailTab {
  switch (value) {
    case "contacts":
    case "deliveries":
    case "legacy":
      return "contacts";

    default:
      return "basic";
  }
}

// App.vueから復元されたタブを反映
watch(
  () => props.activeTab,
  (value) => {
    activeTab.value =
      normalizeTab(value);
  },
  {
    immediate: true,
  }
);

// 内部タブの変更をApp.vueへ通知
function changeTab(
  tab: DetailTab
): void {
  activeTab.value = tab;

  emit(
    "update:activeTab",
    tab
  );
}

// 会社情報の変更をApp.vueへ通知
function updateCompanyField(
  field: CompanyHeaderField,
  value: string
): void {
  if (props.companyDisabled) {
    return;
  }

  emit(
    "update-company-field",
    field,
    value
  );
}

// ========================================
// 顧客備考の編集
// ========================================

function updateCustomerNote(
  event: Event
): void {
  const companyId =
    selectedCompany.value?.id;

  if (
    !companyId ||
    props.companyDisabled
  ) {
    return;
  }

  const value =
    (event.target as HTMLTextAreaElement).value;

  updateCustomerField(
    companyId,
    "company",
    companyId,
    "customer_note",
    customerNote.value,
    value
  );

  customerNote.value = value;
}

// ========================================
// 顧客担当者の編集
// ========================================

function updateContactField(
  recordId: string,
  field: ContactField,
  value: string
): void {
  const companyId =
    selectedCompany.value?.id;

  if (
    !companyId ||
    props.companyDisabled
  ) {
    return;
  }

  const record =
    contacts.value.find(
      (item) => item.id === recordId
    );

  if (!record) {
    return;
  }

  updateCustomerField(
    companyId,
    "contacts",
    recordId,
    field,
    record[field],
    value
  );

  record[field] = value;
}

// ========================================
// 納品情報の編集
// ========================================

function updateDeliveryField(
  recordId: string,
  field: DeliveryField,
  value: CustomerValue
): void {
  const companyId =
    selectedCompany.value?.id;

  if (
    !companyId ||
    props.companyDisabled
  ) {
    return;
  }

  const record =
    deliveries.value.find(
      (item) => item.id === recordId
    );

  if (!record) {
    return;
  }

  switch (field) {
    case "delivery_date":
    case "start_date":
    case "end_date": {
      if (
        value !== null &&
        typeof value !== "string"
      ) {
        return;
      }

      updateCustomerField(
        companyId,
        "deliveries",
        recordId,
        field,
        normalizeCustomerDate(
          record[field]
        ),
        value
      );

      record[field] = value;

      break;
    }

    case "years":
    case "amount": {
      if (
        value !== null &&
        typeof value !== "string"
      ) {
        return;
      }

      updateCustomerField(
        companyId,
        "deliveries",
        recordId,
        field,
        record[field],
        value
      );

      record[field] =
        value ?? undefined;

      break;
    }

    case "has_maintenance": {
      if (
        value !== null &&
        typeof value !== "boolean"
      ) {
        return;
      }

      updateCustomerField(
        companyId,
        "deliveries",
        recordId,
        field,
        record[field],
        value
      );

      record[field] = value;

      break;
    }
  }
}

// ========================================
// 納品明細の編集
// ========================================

function updateDeliveryDetail(
  recordId: string,
  field: string,
  value: CustomerValue
): void {
  const companyId =
    selectedCompany.value?.id;

  if (
    !companyId ||
    props.companyDisabled
  ) {
    return;
  }

  const record =
    deliveries.value.find(
      (item) => item.id === recordId
    );

  // 新規明細
  if (!record) {
    if (!recordId.startsWith("new-")) {
      return;
    }

    const previousValue =
      getCustomerField(
        companyId,
        "deliveries",
        recordId,
        field,
        null
      );

    updateCustomerField(
      companyId,
      "deliveries",
      recordId,
      field,
      previousValue,
      value
    );

    return;
  }

  // 納品分類
  if (field === "category_id") {
    if (typeof value !== "string") {
      return;
    }

    updateCustomerField(
      companyId,
      "deliveries",
      recordId,
      field,
      record.category_id,
      value
    );

    record.category_id = value;

    return;
  }

  // field_01～field_25以外は対象外
  if (!/^field_(0[1-9]|1[0-9]|2[0-5])$/.test(field)) {
    return;
  }

  const column =
    deliveryFieldColumns[field];

  if (column) {
    updateDeliveryField(
      recordId,
      column,
      value
    );

    return;
  }

  record.field_values ??= {};

  updateCustomerField(
    companyId,
    "deliveries",
    recordId,
    field,
    record.field_values[field],
    value
  );

  record.field_values[field] = value;
}

// ========================================
// 旧顧客システム情報の編集
// ========================================

function updateLegacyField(
  recordId: string,
  field: LegacyField,
  value: string
): void {
  const companyId =
    selectedCompany.value?.id;

  if (
    !companyId ||
    props.companyDisabled
  ) {
    return;
  }

  const record =
    legacyRecords.value.find(
      (item) => item.id === recordId
    );

  if (!record) {
    return;
  }

  updateCustomerField(
    companyId,
    "legacyRecords",
    recordId,
    field,
    record[field],
    value
  );

  record[field] = value;
}

// ========================================
// 共通変換処理
// ========================================

// 文字列変換
function stringValue(
  value: unknown
): string | undefined {
  return typeof value === "string"
    ? value
    : undefined;
}

// 数値変換
// PostgreSQLのnumeric型の精度を維持する
function numberValue(
  value: unknown
): number | string | undefined {
  if (typeof value === "number") {
    return Number.isFinite(value)
      ? value
      : undefined;
  }

  if (
    typeof value === "string" &&
    value.trim() !== ""
  ) {
    const converted = Number(value);

    return Number.isFinite(converted)
      ? value
      : undefined;
  }

  return undefined;
}

// 真偽値変換
function booleanValue(
  value: unknown
): boolean | undefined {
  return typeof value === "boolean"
    ? value
    : undefined;
}

// JSONオブジェクト変換
function objectValue(
  value: unknown
): Record<string, unknown> {
  if (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  ) {
    return value as Record<string, unknown>;
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);

      if (
        typeof parsed === "object" &&
        parsed !== null &&
        !Array.isArray(parsed)
      ) {
        return parsed;
      }
    } catch {
      return {};
    }
  }

  return {};
}

// 納品明細の入力値変換
function normalizeFieldValues(
  value: unknown
): Record<string, CustomerValue> {
  const result:
    Record<string, CustomerValue> = {};

  for (
    const [key, item]
    of Object.entries(objectValue(value))
  ) {
    if (
      item === null ||
      typeof item === "boolean"
    ) {
      result[key] = item;

    } else if (
      typeof item === "string" ||
      typeof item === "number"
    ) {
      result[key] = String(item);
    }
  }

  return result;
}

// 納品分類の項目設定
function normalizeFieldSettings(
  value: unknown
): Record<string, FieldSetting> {
  const result:
    Record<string, FieldSetting> = {};

  for (
    const [key, item]
    of Object.entries(objectValue(value))
  ) {
    const setting = objectValue(item);

    result[key] = {
      type:
        stringValue(setting.type) ?? "text",

      label:
        stringValue(setting.label) ?? "",

      enabled:
        setting.enabled === true,

      required:
        setting.required === true,

      sort_no:
        Number(setting.sort_no ?? 0),

      options:
        Array.isArray(setting.options)
          ? setting.options.filter(
              (option): option is string =>
                typeof option === "string"
            )
          : [],
    };
  }

  return result;
}

// FirestoreとPostgreSQLの日付形式を統一
function normalizeDate(
  value: unknown
): unknown {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return value;
  }

  if (value instanceof Date) {
    return Number.isNaN(
      value.getTime()
    )
      ? value
      : value.toISOString();
  }

  if (typeof value === "object") {
    const item =
      value as Record<string, unknown>;

    if (
      typeof item.toDate === "function"
    ) {
      const date =
        (item.toDate as () => Date)();

      return Number.isNaN(
        date.getTime()
      )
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
        seconds * 1000 +
        nanoseconds / 1000000
      );

      return Number.isNaN(
        date.getTime()
      )
        ? value
        : date.toISOString();
    }
  }

  return value;
}

// 日付の並び替え用
function dateValue(
  value: unknown
): number {
  const normalized =
    normalizeDate(value);

  if (!normalized) {
    return 0;
  }

  if (
    typeof normalized === "string"
  ) {
    const timestamp =
      new Date(normalized).getTime();

    return Number.isNaN(timestamp)
      ? 0
      : timestamp;
  }

  return 0;
}

// 会社情報の形式を統一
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

    b_software_id:
      data.b_software_id == null
        ? data.b_software_id
        : String(data.b_software_id),

    software_start_date: normalizeDate(
      data.software_start_date
    ),

    software_end_date: normalizeDate(
      data.software_end_date
    ),
  };
}

// ========================================
// 訪問履歴の共通処理
// ========================================

// 訪問履歴の形式を統一
function normalizeVisit(
  item: ApiRecord | VisitHistoryRecord
): VisitRecord {
  return {
    id: String(item.id),

    date: normalizeDate(
      item.date
    ),

    title: stringValue(
      item.title
    ),

    category: stringValue(
      item.category
    ),

    history_type: stringValue(
      item.history_type
    ),

    user_id:
      item.user_id == null
        ? null
        : String(item.user_id),

    user_name: stringValue(
      item.user_name
    ),

    content: stringValue(
      item.content
    ),

    updated_at: normalizeDate(
      item.updated_at
    ),

    deleted_at: normalizeDate(
      item.deleted_at
    ),
  };
}

// 訪問履歴を日付の降順で並び替え
function sortVisits(
  items: VisitRecord[]
): VisitRecord[] {
  return [...items].sort(
    (a, b) => {
      const difference =
        dateValue(b.date) -
        dateValue(a.date);

      if (difference !== 0) {
        return difference;
      }

      return b.id.localeCompare(
        a.id,
        undefined,
        {
          numeric: true,
        }
      );
    }
  );
}

// エラーメッセージ取得
function getVisitError(
  error: unknown,
  fallback: string
): string {
  return error instanceof Error
    ? error.message
    : fallback;
}

// カテゴリー候補の追加
function addVisitCategory(
  value: unknown
): void {
  if (typeof value !== "string") {
    return;
  }

  const category = value.trim();

  if (!category) {
    return;
  }

  visitCategories.value = [
    ...new Set([
      ...visitCategories.value,
      category,
    ]),
  ].sort(
    (a, b) =>
      a.localeCompare(b, "ja")
  );
}

// カテゴリー・担当者一覧取得
async function loadVisitOptions(): Promise<void> {
  if (visitOptionsLoading.value) {
    return;
  }

  visitOptionsLoading.value = true;
  visitErrorMessage.value = "";

  try {
    const response =
      await getVisitHistoryOptions();

    visitStaff.value =
      response.staff ?? [];

    visitCategories.value = [
      ...new Set(
        (response.categories ?? [])
          .map(
            (category) =>
              category.trim()
          )
          .filter(Boolean)
      ),
    ].sort(
      (a, b) =>
        a.localeCompare(b, "ja")
    );

    currentVisitUserId.value =
      response.currentUserId
        ? String(
            response.currentUserId
          )
        : null;

  } catch (error) {
    console.error(
      "訪問履歴選択肢取得エラー:",
      error
    );

    visitErrorMessage.value =
      getVisitError(
        error,
        "担当者・カテゴリーを取得できませんでした。"
      );

  } finally {
    visitOptionsLoading.value = false;
  }
}

// 保存結果を一覧へ反映
function applySavedVisit(
  record: VisitHistoryRecord
): void {
  const visit =
    normalizeVisit(record);

  visits.value = sortVisits([
    ...visits.value.filter(
      (item) =>
        item.id !== visit.id
    ),

    visit,
  ]);

  addVisitCategory(
    visit.category
  );
}

// ========================================
// 訪問履歴の新規登録
// ========================================

async function handleCreateVisit(
  data: VisitHistoryInput
): Promise<void> {
  const companyId =
    selectedCompany.value?.id;

  if (
    !companyId ||
    visitSaving.value ||
    props.companyDisabled
  ) {
    return;
  }

  visitSaving.value = true;
  visitErrorMessage.value = "";

  try {
    const response =
      await createVisitHistory(
        companyId,
        data
      );

    if (
      selectedCompany.value?.id !==
      companyId
    ) {
      return;
    }

    applySavedVisit(
      response.visit
    );

    visitHistoryRef.value?.finishSave();

  } catch (error) {
    if (
      selectedCompany.value?.id !==
      companyId
    ) {
      return;
    }

    const message = getVisitError(
      error,
      "訪問履歴を登録できませんでした。"
    );

    visitErrorMessage.value =
      message;

    visitHistoryRef.value?.showSaveError(
      message
    );

  } finally {
    visitSaving.value = false;
  }
}

// ========================================
// 訪問履歴の更新
// ========================================

async function handleUpdateVisit(
  visitId: string,
  data: VisitHistoryInput
): Promise<void> {
  const companyId =
    selectedCompany.value?.id;

  if (
    !companyId ||
    visitSaving.value ||
    props.companyDisabled
  ) {
    return;
  }

  visitSaving.value = true;
  visitErrorMessage.value = "";

  try {
    const response =
      await updateVisitHistory(
        companyId,
        visitId,
        data
      );

    if (
      selectedCompany.value?.id !==
      companyId
    ) {
      return;
    }

    applySavedVisit(
      response.visit
    );

    visitHistoryRef.value?.finishSave();

  } catch (error) {
    if (
      selectedCompany.value?.id !==
      companyId
    ) {
      return;
    }

    const message = getVisitError(
      error,
      "訪問履歴を更新できませんでした。"
    );

    visitErrorMessage.value =
      message;

    visitHistoryRef.value?.showSaveError(
      message
    );

  } finally {
    visitSaving.value = false;
  }
}

// ========================================
// 訪問履歴の論理削除
// ========================================

async function handleDeleteVisit(
  visitId: string
): Promise<void> {
  const companyId =
    selectedCompany.value?.id;

  if (
    !companyId ||
    visitSaving.value ||
    props.companyDisabled
  ) {
    return;
  }

  visitSaving.value = true;
  visitErrorMessage.value = "";

  try {
    await deleteVisitHistory(
      companyId,
      visitId
    );

    if (
      selectedCompany.value?.id !==
      companyId
    ) {
      return;
    }

    visits.value =
      visits.value.filter(
        (item) =>
          item.id !== visitId
      );

    visitHistoryRef.value?.finishDelete();

  } catch (error) {
    if (
      selectedCompany.value?.id !==
      companyId
    ) {
      return;
    }

    const message = getVisitError(
      error,
      "訪問履歴を削除できませんでした。"
    );

    visitErrorMessage.value =
      message;

    visitHistoryRef.value?.showSaveError(
      message
    );

  } finally {
    visitSaving.value = false;
  }
}

// ========================================
// Googleカレンダー予定登録
// ========================================

function handleCalendar(): void {
  const company =
    selectedCompany.value;

  if (
    !company ||
    props.companyDisabled ||
    visitSaving.value
  ) {
    return;
  }

  const companyName =
    props.companyFields?.name?.trim() ||
    String(
      company.data.name ?? ""
    ).trim();

  calendarCompanyNames.value = [
    companyName,
  ];

  calendarUserEmail.value =
    getAuth().currentUser?.email ?? "";

  calendarOpen.value = true;
}

// ========================================
// 未保存の顧客情報を復元
// ========================================

function restoreCustomerDrafts(
  companyId: string
): void {
  customerNote.value =
    stringValue(
      getCustomerField(
        companyId,
        "company",
        companyId,
        "customer_note",
        selectedCompany.value?.data.customer_note
      )
    ) ?? "";

  for (const record of contacts.value) {
    const fields: ContactField[] = [
      "name",
      "role",
      "mobile",
    ];

    for (const field of fields) {
      const value = getCustomerField(
        companyId,
        "contacts",
        record.id,
        field,
        record[field]
      );

      record[field] =
        stringValue(value) ?? "";
    }
  }

  for (const record of deliveries.value) {
    record.category_id =
      stringValue(
        getCustomerField(
          companyId,
          "deliveries",
          record.id,
          "category_id",
          record.category_id
        )
      );

    const dateFields = [
      "delivery_date",
      "start_date",
      "end_date",
    ] as const;

    for (const field of dateFields) {
      record[field] = getCustomerField(
        companyId,
        "deliveries",
        record.id,
        field,
        record[field]
      );
    }

    const numberFields = [
      "years",
      "amount",
    ] as const;

    for (const field of numberFields) {
      record[field] = numberValue(
        getCustomerField(
          companyId,
          "deliveries",
          record.id,
          field,
          record[field]
        )
      );
    }

    record.has_maintenance =
      booleanValue(
        getCustomerField(
          companyId,
          "deliveries",
          record.id,
          "has_maintenance",
          record.has_maintenance
        )
      ) ?? null;

    record.field_values ??= {};

    for (let index = 1; index <= 25; index++) {
      const key =
        `field_${String(index).padStart(2, "0")}`;

      if (deliveryFieldColumns[key]) {
        continue;
      }

      const value = getCustomerField(
        companyId,
        "deliveries",
        record.id,
        key,
        record.field_values[key]
      );

      if (
        value === null ||
        typeof value === "string" ||
        typeof value === "boolean"
      ) {
        record.field_values[key] = value;
      }
    }
  }

  // 未保存の新規納品明細
  for (
    const recordId
    of getNewDeliveryIds(companyId)
  ) {
    if (
      deliveries.value.some(
        (record) => record.id === recordId
      )
    ) {
      continue;
    }

    const record: Delivery = {
      id: recordId,
      category_id: stringValue(
        getCustomerField(
          companyId,
          "deliveries",
          recordId,
          "category_id",
          null
        )
      ),
      field_values: {},
    };

    for (let index = 1; index <= 25; index++) {
      const key =
        `field_${String(index).padStart(2, "0")}`;

      const value = getCustomerField(
        companyId,
        "deliveries",
        recordId,
        key,
        null
      );

      if (
        value === null ||
        typeof value === "string" ||
        typeof value === "boolean"
      ) {
        record.field_values![key] = value;

        const column =
          deliveryFieldColumns[key];

        if (column) {
          Object.assign(record, {
            [column]: value,
          });
        }
      }
    }

    deliveries.value.push(record);
  }

  for (const record of legacyRecords.value) {
    const fields: LegacyField[] = [
      "hardware_text",
      "pc_text",
      "printer_text",
      "soft_text",
      "internet",
      "virus_soft",
      "hoshou",
      "webupdate",
    ];

    for (const field of fields) {
      record[field] =
        stringValue(
          getCustomerField(
            companyId,
            "legacyRecords",
            record.id,
            field,
            record[field]
          )
        ) ?? "";
    }
  }
}

// ========================================
// 会社詳細を取得
// ========================================

async function loadCompanyDetails(
  companyId: string
): Promise<void> {
  const requestId =
    ++loadRequestId;

  loadingDetails.value = true;
  errorMessage.value = "";
  visitErrorMessage.value = "";

  calendarOpen.value = false;

  selectedCompany.value = null;

  contacts.value = [];
  deliveries.value = [];
  deliveryCategories.value = [];
  legacyRecords.value = [];
  visits.value = [];
  customerNote.value = "";

  deliveryDetailsKey.value++;

  try {
    if (!companyId) {
      errorMessage.value =
        "会社が指定されていません。";

      return;
    }

    const response =
      await getCompany<
        CompanyDetailResponse
      >(companyId);

    // 別の会社に切り替わった場合は反映しない
    if (
      requestId !== loadRequestId
    ) {
      return;
    }

    // 会社基本情報
    selectedCompany.value = {
      id: String(
        response.company.id
      ),

      data: normalizeCompanyData(
        response.company
      ),
    };

    // 顧客備考
    customerNote.value =
      stringValue(
        response.company.customer_note
      ) ?? "";

    // 会社担当者
    contacts.value =
      response.contacts.map(
        (item) => ({
          id: String(item.id),

          name: stringValue(
            item.name
          ),

          role: stringValue(
            item.role
          ),

          mobile:
            stringValue(
              item.mobile
            ) ?? null,
        })
      );

    // 納品情報
    deliveries.value =
      response.deliveries.map(
        (item) => ({
          id: String(item.id),

          category_id:
            item.category_id == null
              ? undefined
              : String(
                  item.category_id
                ),

          delivery_date: normalizeDate(
            item.delivery_date
          ),

          start_date: normalizeDate(
            item.start_date
          ),

          end_date: normalizeDate(
            item.end_date
          ),

          years: numberValue(
            item.years
          ),

          amount: numberValue(
            item.amount
          ),

          has_maintenance:
            booleanValue(
              item.has_maintenance
            ) ?? null,

          field_values:
            normalizeFieldValues(
              item.field_values
            ),
        })
      );

    // 納品区分マスター
    deliveryCategories.value =
      response.deliveryCategories.map(
        (item) => ({
          id: String(item.id),

          category_name:
            stringValue(
              item.category_name
            ) ?? "",

          sort_no:
            item.sort_no == null
              ? undefined
              : Number(item.sort_no),

          show_delivery_date: booleanValue(
            item.show_delivery_date
          ),

          show_start_date: booleanValue(
            item.show_start_date
          ),

          show_end_date: booleanValue(
            item.show_end_date
          ),

          show_years: booleanValue(
            item.show_years
          ),

          show_amount: booleanValue(
            item.show_amount
          ),

          show_has_maintenance: booleanValue(
            item.show_has_maintenance
          ),

          field_settings:
            normalizeFieldSettings(
              item.field_settings
            ),
        })
      ).sort(
        (a, b) =>
          (a.sort_no ?? Number.MAX_SAFE_INTEGER) -
          (b.sort_no ?? Number.MAX_SAFE_INTEGER) ||
          a.id.localeCompare(
            b.id,
            undefined,
            { numeric: true }
          )
      );

    // 旧顧客システム情報
    legacyRecords.value =
      response.legacyRecords.map(
        (item) => ({
          id: String(item.id),

          hardware_text: stringValue(
            item.hardware_text
          ),

          pc_text: stringValue(
            item.pc_text
          ),

          printer_text: stringValue(
            item.printer_text
          ),

          soft_text: stringValue(
            item.soft_text
          ),

          internet: stringValue(
            item.internet
          ),

          virus_soft: stringValue(
            item.virus_soft
          ),

          hoshou: stringValue(
            item.hoshou
          ),

          webupdate: stringValue(
            item.webupdate
          ),
        })
      );

    // 未保存の顧客情報を復元
    restoreCustomerDrafts(
      selectedCompany.value.id
    );

    // 訪問・作業履歴
    visits.value = sortVisits(
      response.visits.map(
        normalizeVisit
      )
    );

  } catch (error) {
    if (
      requestId !== loadRequestId
    ) {
      return;
    }

    console.error(
      "会社詳細取得エラー:",
      error
    );

    errorMessage.value =
      "会社の詳細情報を読み込めませんでした。";

  } finally {
    if (
      requestId === loadRequestId
    ) {
      loadingDetails.value = false;
    }
  }
}

// ========================================
// 新規納品明細の保存完了後に再取得
// ========================================

watch(
  () => {
    const companyId =
      selectedCompany.value?.id;

    return companyId
      ? customerChanges.has(companyId)
      : false;
  },
  (changed, previouslyChanged) => {
    if (
      changed ||
      !previouslyChanged ||
      !props.companyDisabled
    ) {
      return;
    }

    const companyId =
      selectedCompany.value?.id;

    if (companyId) {
      void loadCompanyDetails(companyId);
    }
  }
);

// 親画面から指定された会社の変更
watch(
  () => props.initialCompanyId,
  (companyId) => {
    void loadCompanyDetails(
      companyId ?? ""
    );

    void loadVisitOptions();
  }
);

// 初期読み込み
onMounted(() => {
  void loadCompanyDetails(
    props.initialCompanyId ?? ""
  );

  void loadVisitOptions();
});
</script>

<template>
  <section class="company-page">

    <!-- 読み込み中 -->
    <p
      v-if="loadingDetails"
      class="company-message"
    >
      会社情報を読み込んでいます...
    </p>

    <!-- エラー表示 -->
    <p
      v-else-if="errorMessage"
      class="company-error"
    >
      {{ errorMessage }}
    </p>

    <!-- 会社詳細 -->
    <div
      v-else-if="selectedCompany"
      class="company-detail-layout"
    >

      <!-- 左側：会社情報・訪問履歴 -->
      <div class="company-detail-main">

        <!-- 基本情報・顧客情報 -->
        <nav
          class="company-tabs"
          aria-label="会社詳細メニュー"
        >
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="company-tab"
            :class="{
              active:
                activeTab === tab.id,
            }"
            :aria-pressed="
              activeTab === tab.id
            "
            @click="changeTab(tab.id)"
          >
            {{ tab.label }}
          </button>
        </nav>

        <!-- 中央のスクロール領域 -->
        <div class="company-content">

          <!-- 基本情報 -->
          <div
            v-show="activeTab === 'basic'"
            class="company-detail-tab-content"
          >
            <section class="company-detail-card">

              <BasicInfo
                :company-data="
                  selectedCompany.data
                "

                :company-fields="
                  companyFields
                "

                :company-options="
                  companyOptions
                "

                :software-master="
                  softwareMaster
                "

                :company-contract-auto="
                  companyContractAuto
                "

                :company-disabled="
                  companyDisabled
                "

                @update-company-field="
                  updateCompanyField
                "
              />

            </section>
          </div>

          <!-- 顧客情報 -->
          <div
            v-show="activeTab === 'contacts'"
            class="company-detail-tab-content"
          >

            <!-- 顧客担当者 -->
            <section class="company-detail-card">

              <Contacts
                :contacts="contacts"

                :disabled="
                  companyDisabled
                "

                @update-field="
                  updateContactField
                "
              />

            </section>

            <!-- 整備ソフト -->
            <section
              v-if="hasMaintenanceSoftware"
              class="company-detail-card"
            >

              <Deliveries
                :deliveries="
                  maintenanceSoftwareDeliveries
                "

                :categories="
                  deliveryCategories
                "

                :disabled="
                  companyDisabled
                "

                @update-field="
                  updateDeliveryField
                "
              >
                <template #software>

                  <LegacyInfo
                    :records="legacyRecords"

                    :disabled="
                      companyDisabled
                    "

                    software-only

                    @update-field="
                      updateLegacyField
                    "
                  />

                </template>
              </Deliveries>

            </section>

            <!-- 旧顧客システム情報 -->
            <section class="company-detail-card">

              <LegacyInfo
                :records="legacyRecords"

                :disabled="
                  companyDisabled
                "

                :exclude-software="
                  hasMaintenanceSoftware
                "

                @update-field="
                  updateLegacyField
                "
              />

            </section>

            <!-- 顧客備考 -->
            <section class="company-detail-card">

              <div class="customer-note-field">

                <label
                  class="customer-note-label"
                >
                  備考
                </label>

                <textarea
                  class="customer-note-textarea"
                  :value="customerNote"
                  :disabled="companyDisabled"
                  @input="updateCustomerNote"
                ></textarea>

              </div>

            </section>

            <!-- 納品明細 -->
            <section class="company-detail-card">

              <DeliveryDetails
                :key="deliveryDetailsKey"

                :deliveries="deliveries"

                :categories="deliveryCategories"

                :software-master="softwareMaster"

                :disabled="companyDisabled"

                @update-field="updateDeliveryDetail"
              />

            </section>

          </div>

          <!-- 訪問履歴：両タブ共通 -->
          <section
            class="
              company-detail-card
              company-detail-visits
            "
          >

            <p
              v-if="visitErrorMessage"
              class="company-error"
            >
              {{ visitErrorMessage }}
            </p>

            <VisitHistory
              ref="visitHistoryRef"

              :visits="visits"

              :staff="visitStaff"

              :categories="visitCategories"

              :current-user-id="
                currentVisitUserId
              "

              :saving="
                visitSaving ||
                visitOptionsLoading ||
                companyDisabled
              "

              @create="handleCreateVisit"

              @update="handleUpdateVisit"

              @delete="handleDeleteVisit"

              @calendar="handleCalendar"
            />

          </section>

        </div>
      </div>

      <!-- 右側：両タブ共通のファイル管理 -->
      <aside
        class="company-detail-sidebar"
        aria-label="関連ファイル"
      >

        <CompanyFiles
          :key="selectedCompany.id"
          :company-id="selectedCompany.id"
        />

      </aside>

    </div>

    <!-- Googleカレンダー予定登録モーダル -->
    <GoogleCalendarModal
      v-model="calendarOpen"
      :company-names="calendarCompanyNames"
      :user-email="calendarUserEmail"
    />

  </section>
</template>
