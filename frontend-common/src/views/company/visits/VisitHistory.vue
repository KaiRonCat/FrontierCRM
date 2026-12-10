<script setup lang="ts">
import { computed, ref, getCurrentInstance } from "vue";

import {
  Clock,
  CalendarPlus,
  Plus,
  Pencil,
  Trash2,
  ChevronDown,
  X,
  Save,
} from "@lucide/vue";

import "./VisitHistory.css";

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

interface Staff {
  id: string | number;
  name: string;
  name_short?: string | null;
}

interface VisitForm {
  date: string;
  title: string;
  category: string;
  user_id: string;
  content: string;
}

const props = withDefaults(
  defineProps<{
    visits: VisitRecord[];
    staff?: Staff[];
    categories?: string[];
    currentUserId?: string | number | null;
    saving?: boolean;
  }>(),
  {
    staff: () => [],
    categories: () => [],
    currentUserId: null,
    saving: false,
  }
);

const emit = defineEmits<{
  (event: "create", data: VisitForm): void;
  (event: "update", id: string, data: VisitForm): void;
  (event: "delete", id: string): void;
  (event: "calendar"): void;
}>();

const instanceId = getCurrentInstance()?.uid ?? 0;

const modalTitleId =
  `visit-history-modal-title-${instanceId}`;

const deleteTitleId =
  `visit-history-delete-title-${instanceId}`;

const categoryListId =
  `visit-history-category-list-${instanceId}`;

// 削除済み履歴を除外
const activeVisits = computed(() =>
  props.visits.filter((visit) => !visit.deleted_at)
);

// 展開中の履歴
const expandedVisits = ref<Set<string>>(new Set());

// 登録・編集モーダル
const modalOpen = ref(false);
const editingId = ref<string | null>(null);

// 削除確認モーダル
const deleteTarget = ref<VisitRecord | null>(null);

// 入力エラー
const errorMessage = ref("");

// 日付変換
function toDate(value: unknown): Date | null {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  let date: Date | null = null;

  if (value instanceof Date) {
    date = value;
  } else if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof value.toDate === "function"
  ) {
    date = value.toDate();
  } else if (
    typeof value === "object" &&
    value !== null &&
    "_seconds" in value &&
    typeof value._seconds === "number"
  ) {
    date = new Date(value._seconds * 1000);
  } else if (
    typeof value === "object" &&
    value !== null &&
    "seconds" in value &&
    typeof value.seconds === "number"
  ) {
    date = new Date(value.seconds * 1000);
  } else if (
    typeof value === "string" ||
    typeof value === "number"
  ) {
    date = new Date(value);
  }

  if (!date || Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}

// 一覧表示用日付
function formatDate(value: unknown): string {
  const date = toDate(value);

  if (!date) {
    return value ? String(value) : "—";
  }

  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

// 日付入力欄用
function formatInputDate(value: unknown): string {
  const date = toDate(value);

  if (!date) {
    return "";
  }

  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find(
    (part) => part.type === "year"
  )?.value;

  const month = parts.find(
    (part) => part.type === "month"
  )?.value;

  const day = parts.find(
    (part) => part.type === "day"
  )?.value;

  return `${year}-${month}-${day}`;
}

// 今日の日付
function today(): string {
  return formatInputDate(new Date());
}

// 入力フォーム初期値
function emptyForm(): VisitForm {
  return {
    date: today(),
    title: "",
    category: "",
    user_id: String(props.currentUserId ?? ""),
    content: "",
  };
}

const form = ref<VisitForm>(emptyForm());

// 既存カテゴリー一覧
const categories = computed(() => {
  const values = [
    ...props.categories,
    ...activeVisits.value.map(
      (visit) => visit.category ?? ""
    ),
  ]
    .map((value) => value.trim())
    .filter(Boolean);

  return [...new Set(values)].sort(
    (a, b) => a.localeCompare(b, "ja")
  );
});

// カテゴリー選択
const categoryOpen = ref(false);
const categoryShowAll = ref(false);
const categoryIndex = ref(-1);

const filteredCategories = computed(() => {
  if (categoryShowAll.value) {
    return categories.value;
  }

  const keyword = form.value.category
    .normalize("NFKC")
    .toLowerCase()
    .trim();

  return categories.value.filter(
    (category) =>
      category
        .normalize("NFKC")
        .toLowerCase()
        .includes(keyword)
  );
});

function openCategoryList(): void {
  if (props.saving) return;

  categoryShowAll.value = true;
  categoryIndex.value = -1;
  categoryOpen.value = true;
}

function toggleCategoryList(): void {
  if (props.saving) return;

  if (categoryOpen.value) {
    closeCategoryList();
  } else {
    openCategoryList();
  }
}

function filterCategoryList(): void {
  categoryShowAll.value = false;
  categoryIndex.value = -1;
  categoryOpen.value = true;
}

function closeCategoryList(): void {
  categoryOpen.value = false;
  categoryIndex.value = -1;
}

function selectCategory(category: string): void {
  form.value.category = category;
  closeCategoryList();
}

function handleCategoryKeydown(
  event: KeyboardEvent
): void {
  if (event.key === "Escape") {
    if (categoryOpen.value) {
      event.preventDefault();
      event.stopPropagation();
      closeCategoryList();
    }

    return;
  }

  if (event.key === "Tab") {
    closeCategoryList();
    return;
  }

  if (
    event.key === "ArrowDown" ||
    event.key === "ArrowUp"
  ) {
    event.preventDefault();

    if (!categoryOpen.value) {
      openCategoryList();
    }

    const length = filteredCategories.value.length;

    if (!length) return;

    if (event.key === "ArrowDown") {
      categoryIndex.value =
        (categoryIndex.value + 1) % length;
    } else {
      categoryIndex.value =
        categoryIndex.value <= 0
          ? length - 1
          : categoryIndex.value - 1;
    }

    return;
  }

  if (
    event.key === "Enter" &&
    categoryOpen.value
  ) {
    event.preventDefault();

    const category =
      filteredCategories.value[categoryIndex.value];

    if (category !== undefined) {
      selectCategory(category);
    } else {
      closeCategoryList();
    }
  }
}

// 空欄表示
function displayValue(
  value?: string | null
): string {
  return value?.trim() || "—";
}

// 担当者表示名
function getStaffName(staff: Staff): string {
  return staff.name_short?.trim() || staff.name;
}

// 一覧タイトル
function getTitle(visit: VisitRecord): string {
  return visit.title?.trim() || "";
}

// 一覧内容
function getSummary(visit: VisitRecord): string {
  return visit.content?.trim() || "";
}

// 履歴種別による背景色
function getHistoryClass(
  visit: VisitRecord
): string {
  if (visit.history_type === "customer") {
    return "visit-history-customer";
  }

  if (visit.history_type === "sales") {
    return "visit-history-sales";
  }

  return "";
}

// 履歴の展開・折りたたみ
function toggleVisit(id: string): void {
  const next = new Set(expandedVisits.value);

  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }

  expandedVisits.value = next;
}

// 新規登録
function openCreate(): void {
  editingId.value = null;
  form.value = emptyForm();
  errorMessage.value = "";
  closeCategoryList();
  modalOpen.value = true;
}

// 編集
function openEdit(visit: VisitRecord): void {
  editingId.value = visit.id;

  const matchedStaff = props.staff.find(
    (staff) =>
      staff.name === visit.user_name ||
      staff.name_short === visit.user_name
  );

  form.value = {
    date: formatInputDate(visit.date),
    title: visit.title ?? "",
    category: visit.category ?? "",
    user_id: String(
      visit.user_id ??
      matchedStaff?.id ??
      ""
    ),
    content: visit.content ?? "",
  };

  errorMessage.value = "";
  closeCategoryList();
  modalOpen.value = true;
}

// モーダルを閉じる
function closeModal(): void {
  if (props.saving) return;

  modalOpen.value = false;
  editingId.value = null;
  errorMessage.value = "";
  closeCategoryList();
}

// 保存
function saveVisit(): void {
  if (props.saving) return;

  errorMessage.value = "";

  if (!form.value.date) {
    errorMessage.value =
      "対応日を入力してください。";
    return;
  }

  if (!form.value.user_id) {
    errorMessage.value =
      "担当者を選択してください。";
    return;
  }

  if ([...form.value.title.trim()].length > 255) {
    errorMessage.value =
      "タイトルは255文字以内で入力してください。";
    return;
  }

  const data: VisitForm = {
    date: form.value.date,
    title: form.value.title.trim(),
    category: form.value.category.trim(),
    user_id: form.value.user_id,
    content: form.value.content.trim(),
  };

  closeCategoryList();

  if (editingId.value) {
    emit("update", editingId.value, data);
  } else {
    emit("create", data);
  }
}

// 保存成功
function finishSave(): void {
  modalOpen.value = false;
  editingId.value = null;
  errorMessage.value = "";
  closeCategoryList();
}

// 保存失敗
function showSaveError(message: string): void {
  errorMessage.value = message;
}

// 削除確認
function openDelete(visit: VisitRecord): void {
  errorMessage.value = "";
  deleteTarget.value = visit;
}

// 削除キャンセル
function cancelDelete(): void {
  if (props.saving) return;

  deleteTarget.value = null;
  errorMessage.value = "";
}

// 削除実行
function confirmDelete(): void {
  if (!deleteTarget.value || props.saving) {
    return;
  }

  errorMessage.value = "";

  emit("delete", deleteTarget.value.id);
}

// 削除成功
function finishDelete(): void {
  if (deleteTarget.value) {
    const next = new Set(expandedVisits.value);

    next.delete(deleteTarget.value.id);
    expandedVisits.value = next;
  }

  deleteTarget.value = null;
  errorMessage.value = "";
}

// カレンダー予定登録
function openCalendar(): void {
  emit("calendar");
}

defineExpose({
  finishSave,
  showSaveError,
  finishDelete,
});
</script>

<template>
  <section class="visit-history">

    <!-- ヘッダー -->
    <div class="visit-history-header">
      <h3 class="visit-history-heading">
        <Clock
          :size="20"
          :stroke-width="1.8"
        />

        <span>訪問履歴・対応ログ</span>
      </h3>

      <div class="visit-history-header-actions">
        <button
          type="button"
          class="visit-history-calendar-button"
          @click="openCalendar"
        >
          <CalendarPlus :size="18" />
          <span>カレンダー</span>
        </button>

        <button
          type="button"
          class="visit-history-add-button"
          :disabled="saving"
          @click="openCreate"
        >
          <Plus :size="18" />
          <span>新規追加</span>
        </button>
      </div>
    </div>

    <!-- 履歴一覧 -->
    <div class="visit-history-table-wrapper">
      <table class="visit-history-table">
        <colgroup>
          <col class="visit-history-col-date" />
          <col class="visit-history-col-title" />
          <col class="visit-history-col-content" />
          <col class="visit-history-col-category" />
          <col class="visit-history-col-user" />
          <col class="visit-history-col-actions" />
        </colgroup>

        <thead>
          <tr>
            <th>日付</th>
            <th>タイトル</th>
            <th>内容</th>
            <th>カテゴリー</th>
            <th>担当者</th>
            <th>操作</th>
          </tr>
        </thead>

        <tbody>
          <template
            v-for="visit in activeVisits"
            :key="visit.id"
          >

            <!-- 履歴行 -->
            <tr
              class="visit-history-row"
              :class="getHistoryClass(visit)"
              @click="toggleVisit(visit.id)"
            >

              <!-- 日付 -->
              <td class="visit-history-date">
                {{ formatDate(visit.date) }}
              </td>

              <!-- タイトル -->
              <td
                class="visit-history-title"
                :title="getTitle(visit)"
              >
                {{ getTitle(visit) }}
              </td>

              <!-- 内容 -->
              <td class="visit-history-content">
                <button
                  type="button"
                  class="visit-history-summary"
                  :aria-expanded="
                    expandedVisits.has(visit.id)
                  "
                  :title="getSummary(visit)"
                  @click.stop="toggleVisit(visit.id)"
                >
                  <span class="visit-history-summary-content">
                    {{ getSummary(visit) || "—" }}
                  </span>

                  <ChevronDown
                    class="visit-history-toggle"
                    :class="{
                      'is-expanded':
                        expandedVisits.has(visit.id),
                    }"
                    :size="16"
                  />
                </button>
              </td>

              <!-- カテゴリー -->
              <td
                class="visit-history-category-cell"
                :title="visit.category"
              >
                {{ visit.category || "" }}
              </td>

              <!-- 担当者 -->
              <td
                class="visit-history-user"
                :title="displayValue(visit.user_name)"
              >
                {{ displayValue(visit.user_name) }}
              </td>

              <!-- 操作 -->
              <td @click.stop>
                <div class="visit-history-row-actions">
                  <button
                    type="button"
                    class="visit-history-edit-button"
                    title="編集"
                    aria-label="履歴を編集"
                    :disabled="saving"
                    @click="openEdit(visit)"
                  >
                    <Pencil :size="17" />
                  </button>

                  <button
                    type="button"
                    class="visit-history-delete-button"
                    title="削除"
                    aria-label="履歴を削除"
                    :disabled="saving"
                    @click="openDelete(visit)"
                  >
                    <Trash2 :size="17" />
                  </button>
                </div>
              </td>
            </tr>

            <!-- 展開した履歴内容 -->
            <tr
              v-if="expandedVisits.has(visit.id)"
              class="visit-history-detail-row"
              :class="getHistoryClass(visit)"
            >
              <td class="visit-history-detail-label">
                内容
              </td>

              <td colspan="5">
                <div class="visit-history-details">
                  <p class="visit-history-value">
                    {{ displayValue(visit.content) }}
                  </p>
                </div>
              </td>
            </tr>

          </template>

          <!-- 履歴なし -->
          <tr v-if="activeVisits.length === 0">
            <td
              colspan="6"
              class="visit-history-empty"
            >
              訪問・作業履歴は登録されていません。
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 新規登録・編集モーダル -->
    <Teleport to="body">
      <div
        v-if="modalOpen"
        class="visit-history-modal-overlay"
        @click.self="closeModal"
        @keydown.esc="closeModal"
      >
        <form
          class="visit-history-modal"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="modalTitleId"
          @submit.prevent="saveVisit"
        >

          <!-- モーダルヘッダー -->
          <div class="visit-history-modal-header">
            <h3 :id="modalTitleId">
              <Pencil
                v-if="editingId"
                :size="20"
              />

              <Plus
                v-else
                :size="20"
              />

              {{
                editingId
                  ? "訪問履歴の編集"
                  : "訪問履歴の新規登録"
              }}
            </h3>

            <button
              type="button"
              class="visit-history-modal-close"
              aria-label="閉じる"
              :disabled="saving"
              @click="closeModal"
            >
              <X :size="22" />
            </button>
          </div>

          <!-- 入力欄 -->
          <div class="visit-history-modal-body">
            <div class="visit-history-form-grid">

              <!-- 日付 -->
              <label class="visit-history-form-field">
                <span>対応日</span>

                <input
                  v-model="form.date"
                  type="date"
                  required
                  :disabled="saving"
                />
              </label>

              <!-- 担当者 -->
              <label class="visit-history-form-field">
                <span>担当者</span>

                <select
                  v-model="form.user_id"
                  required
                  :disabled="saving"
                >
                  <option value="">
                    選択してください
                  </option>

                  <option
                    v-for="item in staff"
                    :key="String(item.id)"
                    :value="String(item.id)"
                  >
                    {{ getStaffName(item) }}
                  </option>
                </select>
              </label>

              <!-- タイトル -->
              <label
                class="
                  visit-history-form-field
                  visit-history-form-full
                "
              >
                <span>タイトル</span>

                <input
                  v-model="form.title"
                  type="text"
                  :disabled="saving"
                />
              </label>

              <!-- カテゴリー -->
              <div
                class="
                  visit-history-form-field
                  visit-history-form-full
                "
              >
                <span>カテゴリー</span>

                <div class="visit-history-category-combo">
                  <input
                    v-model="form.category"
                    type="text"
                    role="combobox"
                    aria-label="カテゴリー"
                    aria-autocomplete="list"
                    :aria-expanded="categoryOpen"
                    :aria-controls="categoryListId"
                    :aria-activedescendant="
                      categoryOpen && categoryIndex >= 0
                        ? `${categoryListId}-${categoryIndex}`
                        : undefined
                    "
                    :disabled="saving"
                    @input="filterCategoryList"
                    @blur="closeCategoryList"
                    @keydown="handleCategoryKeydown"
                  />

                  <button
                    type="button"
                    class="visit-history-category-toggle"
                    aria-label="カテゴリー一覧"
                    :disabled="saving"
                    @mousedown.prevent
                    @click="toggleCategoryList"
                  >
                    <ChevronDown :size="18" />
                  </button>

                  <div
                    v-if="categoryOpen"
                    :id="categoryListId"
                    class="visit-history-category-options"
                    role="listbox"
                  >
                    <div
                      v-for="(category, index) in filteredCategories"
                      :id="`${categoryListId}-${index}`"
                      :key="category"
                      class="visit-history-category-option"
                      :class="{
                        'is-selected': categoryIndex === index,
                      }"
                      role="option"
                      :aria-selected="categoryIndex === index"
                      @mousedown.prevent
                      @click="selectCategory(category)"
                    >
                      {{ category }}
                    </div>

                    <div
                      v-if="filteredCategories.length === 0"
                      class="visit-history-category-empty"
                    >
                      該当するカテゴリーはありません
                    </div>
                  </div>
                </div>
              </div>

              <!-- 内容 -->
              <label
                class="
                  visit-history-form-field
                  visit-history-form-full
                "
              >
                <span>内容</span>

                <textarea
                  v-model="form.content"
                  rows="7"
                  :disabled="saving"
                />
              </label>

            </div>

            <!-- エラーメッセージ -->
            <div
              v-if="errorMessage"
              class="visit-history-form-error"
              role="alert"
            >
              {{ errorMessage }}
            </div>
          </div>

          <!-- 保存・キャンセル -->
          <div class="visit-history-modal-footer">
            <button
              type="button"
              class="visit-history-cancel-button"
              :disabled="saving"
              @click="closeModal"
            >
              キャンセル
            </button>

            <button
              type="submit"
              class="visit-history-save-button"
              :disabled="saving"
            >
              <Save :size="18" />

              {{
                saving
                  ? "保存中..."
                  : "保存"
              }}
            </button>
          </div>

        </form>
      </div>

      <!-- 削除確認モーダル -->
      <div
        v-if="deleteTarget"
        class="visit-history-modal-overlay"
        @click.self="cancelDelete"
        @keydown.esc="cancelDelete"
      >
        <div
          class="
            visit-history-modal
            visit-history-delete-modal
          "
          role="dialog"
          aria-modal="true"
          :aria-labelledby="deleteTitleId"
        >
          <div class="visit-history-modal-header">
            <h3 :id="deleteTitleId">
              <Trash2 :size="20" />
              訪問履歴の削除
            </h3>

            <button
              type="button"
              class="visit-history-modal-close"
              aria-label="閉じる"
              :disabled="saving"
              @click="cancelDelete"
            >
              <X :size="22" />
            </button>
          </div>

          <div class="visit-history-modal-body">
            <p class="visit-history-delete-message">
              この訪問履歴を削除しますか？
            </p>

            <div class="visit-history-delete-preview">
              <span>
                {{ formatDate(deleteTarget.date) }}
              </span>

              <strong>
                {{ displayValue(deleteTarget.title) }}
              </strong>

              <p>
                {{ displayValue(deleteTarget.content) }}
              </p>
            </div>

            <div
              v-if="errorMessage"
              class="visit-history-form-error"
              role="alert"
            >
              {{ errorMessage }}
            </div>
          </div>

          <div class="visit-history-modal-footer">
            <button
              type="button"
              class="visit-history-cancel-button"
              :disabled="saving"
              @click="cancelDelete"
            >
              キャンセル
            </button>

            <button
              type="button"
              class="visit-history-confirm-delete"
              :disabled="saving"
              @click="confirmDelete"
            >
              <Trash2 :size="18" />
              削除
            </button>
          </div>
        </div>
      </div>

    </Teleport>
  </section>
</template>
