<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";

// Lucideアイコン
import {
  Search, // 名称検索
  Plus,   // 新規登録
  Save,   // 保存
  Grip,   // ドラッグ並び替え
  X,      // 新規入力行の取り消し
} from "@lucide/vue";

import {
  getDealerMaster,
  saveDealerMaster,
} from "../../../data/adminApi";
import "./DealerMaster.css";

interface DealerItem {
  id: string;
  name: string;
  sort_no: number;
  is_internal: boolean;
}

interface DealerRow {
  key: string;
  id: string | null;
  name: string;
  is_internal: boolean;
}

const originalList = ref<DealerRow[]>([]);
const dealerList = ref<DealerRow[]>([]);

const searchText = ref("");
const isLoading = ref(false);
const isSaving = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

const draggedItemKey = ref<string | null>(null);
const dragTargetKey = ref<string | null>(null);

let newRowNumber = 0;

// 未保存の変更があるか確認
const hasChanges = computed(() => {
  return (
    JSON.stringify(dealerList.value) !==
    JSON.stringify(originalList.value)
  );
});

// 検索結果
const filteredDealerList = computed(() => {
  const keyword = searchText.value.trim().toLowerCase();

  return dealerList.value
    .map((item, index) => ({
      item,
      sortNo: index + 1,
    }))
    .filter(({ item }) =>
      item.name.toLowerCase().includes(keyword),
    );
});

// 並び替え可能か確認
const canReorder = computed(() => {
  return (
    !searchText.value.trim() &&
    !isLoading.value &&
    !isSaving.value
  );
});

function formatSortNo(value: number) {
  return String(value).padStart(2, "0");
}

function cloneList(list: DealerRow[]): DealerRow[] {
  return list.map((item) => ({ ...item }));
}

// 行の変更状態
function isModified(item: DealerRow) {
  if (item.id === null) {
    return true;
  }

  const originalIndex = originalList.value.findIndex(
    (row) => row.id === item.id,
  );

  const currentIndex = dealerList.value.findIndex(
    (row) => row.key === item.key,
  );

  const original = originalList.value[originalIndex];

  if (!original) {
    return true;
  }

  return (
    original.name !== item.name ||
    original.is_internal !== item.is_internal ||
    originalIndex !== currentIndex
  );
}

function clearMessages() {
  errorMessage.value = "";
  successMessage.value = "";
}

// 販売店・営業所一覧取得
async function loadDealers(): Promise<boolean> {
  isLoading.value = true;

  try {
    const items = await getDealerMaster<DealerItem[]>();

    const rows: DealerRow[] = [...items]
      .sort((a, b) => {
        return (
          Number(a.sort_no ?? 0) -
            Number(b.sort_no ?? 0) ||
          String(a.name ?? "").localeCompare(
            String(b.name ?? ""),
            "ja",
          )
        );
      })
      .map((item) => ({
        key: `dealer-${item.id}`,
        id: String(item.id),
        name: String(item.name ?? ""),
        is_internal: item.is_internal === true,
      }));

    originalList.value = cloneList(rows);
    dealerList.value = cloneList(rows);

    return true;
  } catch (error) {
    console.error(
      "販売店・営業所一覧取得エラー",
      error,
    );

    errorMessage.value =
      "販売店・営業所一覧を取得できませんでした。";

    return false;
  } finally {
    isLoading.value = false;
  }
}

// 新規入力行の追加
async function addDealer() {
  if (isLoading.value || isSaving.value) {
    return;
  }

  clearMessages();

  searchText.value = "";

  newRowNumber++;

  const key = `new-dealer-${newRowNumber}`;

  dealerList.value.push({
    key,
    id: null,
    name: "",
    is_internal: false,
  });

  await nextTick();

  const input = document.getElementById(
    `dealer-name-${key}`,
  ) as HTMLInputElement | null;

  input?.focus();

  input?.scrollIntoView({
    block: "nearest",
    behavior: "smooth",
  });
}

// 未保存の新規入力行を取り消す
function removeNewDealer(key: string) {
  if (isSaving.value) {
    return;
  }

  const index = dealerList.value.findIndex(
    (item) =>
      item.key === key &&
      item.id === null,
  );

  if (index === -1) {
    return;
  }

  dealerList.value.splice(index, 1);

  clearMessages();
}

// 未保存の変更をすべて取り消す
function cancelChanges() {
  if (isSaving.value || !hasChanges.value) {
    return;
  }

  dealerList.value = cloneList(originalList.value);

  draggedItemKey.value = null;
  dragTargetKey.value = null;

  clearMessages();
}

// 一括保存
async function saveChanges() {
  if (
    isLoading.value ||
    isSaving.value ||
    !hasChanges.value
  ) {
    return;
  }

  clearMessages();

  const items = dealerList.value.map((item) => ({
    id: item.id,
    name: item.name.trim(),
    is_internal: item.is_internal,
  }));

  // 名称の入力確認
  const emptyIndex = items.findIndex(
    (item) => !item.name,
  );

  if (emptyIndex !== -1) {
    errorMessage.value =
      `${emptyIndex + 1}行目の名称を入力してください。`;

    searchText.value = "";

    await nextTick();

    const row = dealerList.value[emptyIndex];

    if (row) {
      document
        .getElementById(`dealer-name-${row.key}`)
        ?.focus();
    }

    return;
  }

  // 名称の重複確認
  const names = new Set<string>();

  for (const item of items) {
    if (names.has(item.name)) {
      errorMessage.value =
        `名称「${item.name}」が重複しています。`;

      return;
    }

    names.add(item.name);
  }

  isSaving.value = true;

  try {
    await saveDealerMaster<{
      success: boolean;
    }>(items);
  } catch (error) {
    console.error(
      "販売店・営業所一括保存エラー",
      error,
    );

    errorMessage.value =
      error instanceof Error
        ? error.message
        : "販売店・営業所を保存できませんでした。";

    isSaving.value = false;

    return;
  }

  // 保存後に最新データを取得
  const loaded = await loadDealers();

  if (loaded) {

    successMessage.value = "保存しました。";

    setTimeout(() => {
      successMessage.value = "";
    }, 3000);

  } else {
    // 保存済みデータの二重登録を防止
    originalList.value = [];
    dealerList.value = [];

    errorMessage.value =
      "保存は完了しましたが、一覧を再取得できませんでした。再読み込みしてください。";
  }

  isSaving.value = false;
}

// ドラッグ開始
function startDrag(
  event: DragEvent,
  item: DealerRow,
) {
  if (!canReorder.value) {
    event.preventDefault();
    return;
  }

  draggedItemKey.value = item.key;

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";

    event.dataTransfer.setData(
      "text/plain",
      item.key,
    );
  }
}

// ドラッグ中
function dragOver(
  event: DragEvent,
  item: DealerRow,
) {
  if (
    !canReorder.value ||
    !draggedItemKey.value
  ) {
    return;
  }

  event.preventDefault();

  dragTargetKey.value = item.key;

  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = "move";
  }
}

// 並び替え
function dropItem(
  event: DragEvent,
  targetItem: DealerRow,
) {
  event.preventDefault();

  const sourceKey = draggedItemKey.value;

  draggedItemKey.value = null;
  dragTargetKey.value = null;

  if (
    !canReorder.value ||
    !sourceKey ||
    sourceKey === targetItem.key
  ) {
    return;
  }

  const sourceIndex = dealerList.value.findIndex(
    (item) => item.key === sourceKey,
  );

  const targetIndex = dealerList.value.findIndex(
    (item) => item.key === targetItem.key,
  );

  if (
    sourceIndex === -1 ||
    targetIndex === -1
  ) {
    return;
  }

  const movedItem = dealerList.value[sourceIndex];

  if (!movedItem) {
    return;
  }

  dealerList.value.splice(sourceIndex, 1);

  dealerList.value.splice(
    targetIndex,
    0,
    movedItem,
  );

  clearMessages();
}

// ドラッグ終了
function endDrag() {
  draggedItemKey.value = null;
  dragTargetKey.value = null;
}

onMounted(() => {
  loadDealers();
});
</script>

<template>
  <div class="dealer-master-page">
    <div class="dealer-master-toolbar">
      <div class="dealer-master-search-wrap">

        <!-- アイコン：名称検索 -->
        <Search
          class="dealer-master-search-icon"
          :size="18"
          :stroke-width="1.8"
          aria-hidden="true"
        />

        <input
          v-model="searchText"
          type="text"
          class="dealer-master-search-input"
          placeholder="名称で検索"
          :disabled="isSaving"
        />
      </div>

      <span
        v-if="hasChanges"
        class="dealer-master-unsaved"
      >
        <span class="dealer-master-unsaved-dot"></span>
        未保存の変更があります
      </span>

      <div class="dealer-master-toolbar-actions">
        <button
          type="button"
          class="dealer-master-add-button"
          :disabled="
            isLoading ||
            isSaving ||
            originalList.length === 0
          "
          @click="addDealer"
        >
          <!-- アイコン：新規登録 -->
          <Plus
            :size="18"
            aria-hidden="true"
          />

          新規登録
        </button>

        <button
          type="button"
          class="dealer-master-cancel-button"
          :disabled="
            !hasChanges ||
            isLoading ||
            isSaving
          "
          @click="cancelChanges"
        >
          キャンセル
        </button>

        <button
          type="button"
          class="dealer-master-save-button"
          :disabled="
            !hasChanges ||
            isLoading ||
            isSaving
          "
          @click="saveChanges"
        >
          <!-- アイコン：保存 -->
          <Save
            :size="18"
            aria-hidden="true"
          />

          {{ isSaving ? "保存中..." : "保存" }}
        </button>
      </div>
    </div>

    <div
      v-if="errorMessage"
      class="dealer-master-error-message"
    >
      {{ errorMessage }}
    </div>

    <div
      v-if="successMessage"
      class="dealer-master-success-message"
    >
      {{ successMessage }}
    </div>

    <div
      class="dealer-master-table-wrapper"
    >
      <table class="dealer-master-table">
        <thead>
          <tr>
            <th class="dealer-master-drag-column"></th>

            <th class="dealer-master-sort-column">
              表示順
            </th>

            <th class="dealer-master-name-column">
              名称
            </th>

            <th class="dealer-master-internal-column">
              社内営業所
            </th>

            <th class="dealer-master-action-column"></th>
          </tr>
        </thead>

        <tbody>
          <tr
            v-for="{ item, sortNo } in filteredDealerList"
            :key="item.key"
            :class="{
              'dealer-master-modified':
                isModified(item),

              'dealer-master-new-row':
                item.id === null,

              'dealer-master-dragging':
                draggedItemKey === item.key,

              'dealer-master-drag-target':
                dragTargetKey === item.key &&
                draggedItemKey !== item.key,
            }"
            @dragover="dragOver($event, item)"
            @drop="dropItem($event, item)"
          >
            <td class="dealer-master-drag-column">
              <span
                class="dealer-master-drag-handle"
                :class="{
                  'dealer-master-drag-disabled':
                    !canReorder,
                }"
                :draggable="canReorder"
                title="ドラッグして並び替え"
                @dragstart="startDrag($event, item)"
                @dragend="endDrag"
              >
                <!-- アイコン：ドラッグ並び替え -->
                <Grip
                  :size="20"
                  aria-hidden="true"
                />
              </span>
            </td>

            <td class="dealer-master-sort-cell">
              {{ formatSortNo(sortNo) }}
            </td>

            <td class="dealer-master-name-cell">
              <input
                :id="`dealer-name-${item.key}`"
                v-model="item.name"
                type="text"
                class="dealer-master-name-input"
                aria-label="販売店・営業所名称"
                placeholder="名称を入力"
                :disabled="isLoading || isSaving"
                @input="clearMessages"
              />
            </td>

            <td class="dealer-master-internal-cell">
              <label class="dealer-master-switch-label">
                <input
                  v-model="item.is_internal"
                  type="checkbox"
                  class="dealer-master-switch-input"
                  aria-label="社内営業所"
                  :disabled="isLoading || isSaving"
                  @change="clearMessages"
                />

                <span class="dealer-master-switch"></span>

                <span class="dealer-master-switch-text">
                  {{ item.is_internal ? "ON" : "OFF" }}
                </span>
              </label>
            </td>

            <td class="dealer-master-action-column">
              <button
                v-if="item.id === null"
                type="button"
                class="dealer-master-remove-button"
                title="新規入力行を取り消す"
                aria-label="新規入力行を取り消す"
                :disabled="isSaving"
                @click="removeNewDealer(item.key)"
              >
                <!-- アイコン：新規入力行の取り消し -->
                <X
                  :size="18"
                  aria-hidden="true"
                />
              </button>
            </td>
          </tr>

          <tr v-if="isLoading">
            <td
              colspan="5"
              class="dealer-master-loading-message"
            >
              読み込み中...
            </td>
          </tr>

          <tr
            v-if="
              !isLoading &&
              filteredDealerList.length === 0
            "
          >
            <td
              colspan="5"
              class="dealer-master-empty-message"
            >
              該当する販売店・営業所がありません。
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="dealer-master-count">
      <span>表示件数</span>
      <strong>{{ filteredDealerList.length }}</strong>
      <span>件</span>
    </div>
  </div>
</template>