<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";

// Lucideアイコン
import {
  Search,      // 検索
  Plus,        // 新規登録
  CircleAlert, // エラー表示
  Grip,        // 並び替え
  PencilLine,  // 編集
} from "@lucide/vue";

import {
  getSoftware,
  createSoftware,
  updateSoftware,
  deleteSoftware as deleteSoftwareApi,
  reorderSoftware,
} from "../../../data/adminApi";

import SoftwareModal from "./SoftwareModal.vue";
import "./Software.css";

type SoftwarePurpose = "整備" | "鈑金" | "両方";

interface SoftwareItem {
  id: string;
  maker: string;
  code: number;
  name: string;
  name_short: string;
  type: string;
  purpose: string;
  sort_no: number;
  visible: boolean;
  created_at: unknown;
  deleted_at: unknown;
}

interface SoftwareForm {
  maker: string;
  code: number;
  name: string;
  name_short: string;
  type: string;
  purpose: SoftwarePurpose;
  sort_no: number;
  visible: boolean;
}

const softwareList = ref<SoftwareItem[]>([]);
const searchText = ref("");
const isLoading = ref(false);
const isSaving = ref(false);
const isSavingOrder = ref(false);
const isSavingVisibility = ref(false);
const errorMessage = ref("");

const isBusy = computed(() =>
  isLoading.value ||
  isSaving.value ||
  isSavingOrder.value ||
  isSavingVisibility.value
);

const modalVisible = ref(false);
const modalMode = ref<"create" | "edit">("create");
const selectedSoftware = ref<SoftwareItem | null>(null);

const draggedItemId = ref<string | null>(null);

const tableWrapperRef = ref<HTMLElement | null>(null);
const searchInputRef = ref<HTMLInputElement | null>(null);

const savedViewPosition = ref({
  scrollTop: 0,
  windowScrollY: 0,
});

const nextSortNo = computed(() => {
  if (softwareList.value.length === 0) {
    return 1;
  }

  const maxSortNo = Math.max(
    ...softwareList.value.map((item) => Number(item.sort_no) || 0),
  );

  return maxSortNo + 1;
});

const filteredSoftwareList = computed(() => {
  const keyword = searchText.value.trim().toLowerCase();

  const list = [...softwareList.value];

  if (keyword) {
    return list
      .filter((item) => {
        return [
          item.maker,
          item.name,
          item.name_short,
          item.type,
          item.purpose,
        ].some((value) =>
          String(value ?? "").toLowerCase().includes(keyword),
        );
      })
      .sort(sortSoftware);
  }

  return list.sort(sortSoftware);
});

function sortSoftware(a: SoftwareItem, b: SoftwareItem) {
  const sortDifference =
    Number(a.sort_no ?? 0) - Number(b.sort_no ?? 0);

  if (sortDifference !== 0) {
    return sortDifference;
  }

  return Number(a.code ?? 0) - Number(b.code ?? 0);
}

function formatSortNo(value: number) {
  return String(value).padStart(2, "0");
}

function saveCurrentViewPosition() {
  savedViewPosition.value = {
    scrollTop: tableWrapperRef.value?.scrollTop ?? 0,
    windowScrollY: window.scrollY,
  };
}

async function restoreViewPosition() {
  await nextTick();

  if (tableWrapperRef.value) {
    tableWrapperRef.value.scrollTop =
      savedViewPosition.value.scrollTop;
  }

  window.scrollTo({
    top: savedViewPosition.value.windowScrollY,
    behavior: "auto",
  });
}

// ソフトウェア一覧取得
async function loadSoftware() {
  isLoading.value = true;
  errorMessage.value = "";

  try {
    const items = await getSoftware<SoftwareItem[]>();

    softwareList.value = items
      .map((item) => {
        return {
          id: String(item.id),
          maker: String(item.maker ?? ""),
          code: Number(item.code ?? 1),
          name: String(item.name ?? ""),
          name_short: String(item.name_short ?? ""),
          type: String(item.type ?? ""),
          purpose: String(item.purpose ?? ""),
          sort_no: Number(item.sort_no ?? 0),
          visible: item.visible !== false,
          created_at: item.created_at ?? null,
          deleted_at: item.deleted_at ?? null,
        };
      })
      .filter((item) => item.deleted_at == null)
      .sort(sortSoftware);
  } catch (error) {
    console.error("ソフトウェア一覧の取得に失敗しました。", error);
    errorMessage.value = "ソフトウェア一覧を取得できませんでした。";
  } finally {
    isLoading.value = false;
  }
}

// プルダウン表示・非表示の保存
async function changeSoftwareVisibility(
  item: SoftwareItem,
  event: Event
) {
  const target = event.target as HTMLInputElement;

  if (isBusy.value || modalVisible.value) {
    target.checked = item.visible;
    return;
  }

  const previousVisible = item.visible;
  const newVisible = target.checked;

  if (previousVisible === newVisible) {
    return;
  }

  isSavingVisibility.value = true;
  errorMessage.value = "";

  item.visible = newVisible;

  try {
    await updateSoftware<{ success: boolean }>(
      item.id,
      {
        visible: newVisible,
      },
    );
  } catch (error) {
    item.visible = previousVisible;
    target.checked = previousVisible;

    console.error(
      "プルダウン表示設定の保存に失敗しました。",
      error
    );

    errorMessage.value =
      "プルダウン表示設定を保存できませんでした。";
  } finally {
    isSavingVisibility.value = false;
  }
}

function openCreateModal() {
  if (isBusy.value) {
    return;
  }

  saveCurrentViewPosition();

  selectedSoftware.value = null;
  modalMode.value = "create";
  modalVisible.value = true;
}

function openEditModal(item: SoftwareItem) {
  if (isBusy.value) {
    return;
  }

  saveCurrentViewPosition();

  selectedSoftware.value = { ...item };
  modalMode.value = "edit";
  modalVisible.value = true;
}

function closeModal() {
  modalVisible.value = false;
  selectedSoftware.value = null;
}

// ソフトウェア新規登録・更新
async function saveSoftware(form: SoftwareForm) {
  if (isBusy.value) {
    return;
  }

  isSaving.value = true;
  errorMessage.value = "";

  try {
    const values = {
      maker: form.maker,
      code: Number(form.code),
      name: form.name,
      name_short: form.name_short,
      type: form.type,
      purpose: form.purpose,
      sort_no: Number(form.sort_no),
      visible: form.visible,
    };

    if (modalMode.value === "edit" && selectedSoftware.value) {
      await updateSoftware<{ success: boolean }>(
        selectedSoftware.value.id,
        values,
      );
    } else {
      await createSoftware<{
        success: boolean;
        id: string;
      }>(values);
    }

    closeModal();
    await loadSoftware();
    await restoreViewPosition();

    await nextTick();
    searchInputRef.value?.focus();
  } catch (error) {
    console.error("ソフトウェアの保存に失敗しました。", error);
    errorMessage.value = "ソフトウェアを保存できませんでした。";
  } finally {
    isSaving.value = false;
  }
}

// ソフトウェア論理削除
async function deleteSoftware(id: string) {
  if (isBusy.value) {
    return;
  }

  isSaving.value = true;
  errorMessage.value = "";

  try {
    await deleteSoftwareApi<{ success: boolean }>(id);

    closeModal();
    await loadSoftware();
    await restoreViewPosition();

    await nextTick();
    searchInputRef.value?.focus();
  } catch (error) {
    console.error("ソフトウェアの削除に失敗しました。", error);
    errorMessage.value = "ソフトウェアを削除できませんでした。";
  } finally {
    isSaving.value = false;
  }
}

function startDrag(event: DragEvent, item: SoftwareItem) {
  if (
    searchText.value.trim() !== "" ||
    isBusy.value ||
    modalVisible.value
  ) {
    event.preventDefault();
    return;
  }

  draggedItemId.value = item.id;

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", item.id);
  }
}

function dragOver(event: DragEvent) {
  if (draggedItemId.value) {
    event.preventDefault();

    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "move";
    }
  }
}

// ソフトウェア表示順の保存
async function dropItem(event: DragEvent, targetItem: SoftwareItem) {
  event.preventDefault();

  const sourceId =
    draggedItemId.value ||
    event.dataTransfer?.getData("text/plain");

  draggedItemId.value = null;

  if (!sourceId || sourceId === targetItem.id || isBusy.value) {
    return;
  }

  if (searchText.value.trim() !== "") {
    return;
  }

  saveCurrentViewPosition();

  const reorderedList = [...softwareList.value].sort(sortSoftware);

  const sourceIndex = reorderedList.findIndex(
    (item) => item.id === sourceId,
  );

  const targetIndex = reorderedList.findIndex(
    (item) => item.id === targetItem.id,
  );

  if (sourceIndex === -1 || targetIndex === -1) {
    return;
  }

  const [movedItem] = reorderedList.splice(sourceIndex, 1);
  reorderedList.splice(targetIndex, 0, movedItem);

  isSavingOrder.value = true;
  errorMessage.value = "";

  try {
    await reorderSoftware<{ success: boolean }>(
      reorderedList.map((item) => item.id),
    );

    await loadSoftware();
    await restoreViewPosition();
  } catch (error) {
    console.error("表示順の保存に失敗しました。", error);
    errorMessage.value = "表示順を保存できませんでした。";
    await loadSoftware();
  } finally {
    isSavingOrder.value = false;
  }
}

function endDrag() {
  draggedItemId.value = null;
}

onMounted(() => {
  loadSoftware();
});
</script>

<template>
  <div class="software-page">
    <div class="software-toolbar">
      <div class="software-search-wrap">
        <!-- アイコン：検索 -->
        <Search
          class="software-search-icon"
          :size="18"
          :stroke-width="1.8"
          aria-hidden="true"
        />

        <input
          ref="searchInputRef"
          v-model="searchText"
          type="text"
          class="software-search-input"
          placeholder="メーカー・名称などで検索"
        />
      </div>

      <span
        v-if="isSavingOrder || isSavingVisibility"
        class="software-order-saving"
      >
        <span class="software-saving-dot"></span>
        {{
          isSavingOrder
            ? "表示順を保存しています..."
            : "表示設定を保存しています..."
        }}
      </span>

      <button
        type="button"
        class="software-add-button"
        :disabled="isBusy"
        @click="openCreateModal"
      >
        <!-- アイコン：新規登録 -->
        <Plus
          :size="18"
          :stroke-width="2"
          aria-hidden="true"
        />
        新規登録
      </button>
    </div>

    <div
      v-if="errorMessage"
      class="software-error-message"
    >
      <!-- アイコン：エラー表示 -->
      <CircleAlert
        :size="19"
        :stroke-width="1.8"
        aria-hidden="true"
      />
      {{ errorMessage }}
    </div>

    <div
      ref="tableWrapperRef"
      class="software-table-wrapper"
    >
      <table class="software-table">
        <thead>
          <tr>
            <th class="software-drag-column"></th>
            <th>メーカー</th>
            <th>正式名称</th>
            <th>略称</th>
            <th>用途</th>
            <th class="software-visible-column">
              プルダウン表示
            </th>
            <th>表示順</th>
            <th class="software-action-column"></th>
          </tr>
        </thead>

        <tbody>
          <tr
            v-for="item in filteredSoftwareList"
            :key="item.id"
            :class="{
              'software-dragging': draggedItemId === item.id,
            }"
            draggable="true"
            @dblclick="openEditModal(item)"
            @dragstart="startDrag($event, item)"
            @dragover="dragOver"
            @drop="dropItem($event, item)"
            @dragend="endDrag"
          >
            <td class="software-drag-column">
              <span
                class="software-drag-handle"
                title="ドラッグして並び替え"
              >
                <!-- アイコン：並び替え -->
                <Grip
                  :size="20"
                  :stroke-width="1.8"
                  aria-hidden="true"
                />
              </span>
            </td>

            <td>{{ item.maker }}</td>
            <td class="software-name-cell">{{ item.name }}</td>
            <td>{{ item.name_short }}</td>
            <td>
              <span class="software-purpose-badge">
                {{ item.purpose }}
              </span>
            </td>

            <!-- プルダウン表示設定 -->
            <td
              class="software-visible-column"
              @click.stop
              @dblclick.stop
              @dragstart.stop.prevent
            >
              <input
                type="checkbox"
                class="software-visible-checkbox"
                :checked="item.visible"
                :disabled="isBusy || modalVisible"
                :aria-label="`${item.name_short}のプルダウン表示`"
                :title="item.visible ? '表示' : '非表示'"
                @change="changeSoftwareVisibility(item, $event)"
              />
            </td>

            <td class="software-sort-cell">
              {{ formatSortNo(item.sort_no) }}
            </td>

            <td class="software-action-column">
              <button
                type="button"
                class="software-edit-button"
                aria-label="編集"
                title="編集"
                :disabled="isBusy"
                @click.stop="openEditModal(item)"
              >
                <!-- アイコン：編集 -->
                <PencilLine
                  :size="18"
                  :stroke-width="1.8"
                  color="navy"
                  aria-hidden="true"
                />
              </button>
            </td>
          </tr>

          <tr v-if="!isLoading && filteredSoftwareList.length === 0">
            <td
              colspan="8"
              class="software-empty-message"
            >
              <div class="software-empty-content">
                <!-- アイコン：検索結果なし -->
                <Search
                  :size="30"
                  :stroke-width="1.5"
                  aria-hidden="true"
                />
                <span>該当するソフトウェアがありません。</span>
              </div>
            </td>
          </tr>

          <tr v-if="isLoading">
            <td
              colspan="8"
              class="software-loading-message"
            >
              読み込み中...
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="software-count">
      <span>表示件数</span>
      <strong>{{ filteredSoftwareList.length }}</strong>
      <span>件</span>
    </div>

    <SoftwareModal
      :visible="modalVisible"
      :mode="modalMode"
      :software="selectedSoftware"
      :saving="isSaving"
      :next-sort-no="nextSortNo"
      @close="closeModal"
      @save="saveSoftware"
      @delete="deleteSoftware"
    />
  </div>
</template>
