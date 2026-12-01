
<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import {
  addDoc,
  collection,
  doc,
  getDocs,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { db } from "../../../firebase";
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
}

const softwareList = ref<SoftwareItem[]>([]);
const searchText = ref("");
const isLoading = ref(false);
const isSaving = ref(false);
const isSavingOrder = ref(false);
const errorMessage = ref("");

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

async function loadSoftware() {
  isLoading.value = true;
  errorMessage.value = "";

  try {
    const snapshot = await getDocs(collection(db, "software"));

    softwareList.value = snapshot.docs
      .map((document) => {
        const data = document.data();

        return {
          id: document.id,
          maker: String(data.maker ?? ""),
          code: Number(data.code ?? 1),
          name: String(data.name ?? ""),
          name_short: String(data.name_short ?? ""),
          type: String(data.type ?? ""),
          purpose: String(data.purpose ?? ""),
          sort_no: Number(data.sort_no ?? 0),
          created_at: data.created_at ?? null,
          deleted_at: data.deleted_at ?? null,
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

function openCreateModal() {
  saveCurrentViewPosition();

  selectedSoftware.value = null;
  modalMode.value = "create";
  modalVisible.value = true;
}

function openEditModal(item: SoftwareItem) {
  saveCurrentViewPosition();

  selectedSoftware.value = { ...item };
  modalMode.value = "edit";
  modalVisible.value = true;
}

function closeModal() {
  modalVisible.value = false;
  selectedSoftware.value = null;
}

async function saveSoftware(form: SoftwareForm) {
  if (isSaving.value) {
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
    };

    if (modalMode.value === "edit" && selectedSoftware.value) {
      const softwareRef = doc(
        db,
        "software",
        selectedSoftware.value.id,
      );

      await updateDoc(softwareRef, values);
    } else {
      await addDoc(collection(db, "software"), {
        ...values,
        created_at: serverTimestamp(),
        deleted_at: null,
      });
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

async function deleteSoftware(id: string) {
  if (isSaving.value) {
    return;
  }

  isSaving.value = true;
  errorMessage.value = "";

  try {
    const softwareRef = doc(db, "software", id);

    await updateDoc(softwareRef, {
      deleted_at: serverTimestamp(),
    });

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
  if (searchText.value.trim() !== "" || isSavingOrder.value) {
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

async function dropItem(event: DragEvent, targetItem: SoftwareItem) {
  event.preventDefault();

  const sourceId =
    draggedItemId.value ||
    event.dataTransfer?.getData("text/plain");

  draggedItemId.value = null;

  if (!sourceId || sourceId === targetItem.id || isSavingOrder.value) {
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
    await Promise.all(
      reorderedList.map((item, index) => {
        return updateDoc(doc(db, "software", item.id), {
          sort_no: index + 1,
        });
      }),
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
    <div class="software-heading">
      <div class="software-title-group">
        <div class="software-title-icon">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            width="23"
            height="23"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M7 8h10M7 12h10M7 16h5" />
          </svg>
        </div>
        <div>
          <h2>ソフトウェア</h2>
          <p>登録されているソフトウェアの管理・表示順の設定</p>
        </div>
      </div>

      <div class="software-heading-actions">
        <button
          type="button"
          class="software-reload-button"
          :disabled="isLoading || isSaving || isSavingOrder"
          @click="loadSoftware"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            width="17"
            height="17"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M20 7v5h-5" />
            <path d="M4 17v-5h5" />
            <path d="M5.6 9a7 7 0 0 1 11.6-2L20 12" />
            <path d="M4 12l2.8 5a7 7 0 0 0 11.6-2" />
          </svg>
          再読み込み
        </button>

        <button
          type="button"
          class="software-add-button"
          :disabled="isSaving || isSavingOrder"
          @click="openCreateModal"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          新規登録
        </button>
      </div>
    </div>

    <div class="software-toolbar">
      <div class="software-search-wrap">
        <svg
          class="software-search-icon"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-4-4" />
        </svg>
        <input
          ref="searchInputRef"
          v-model="searchText"
          type="text"
          class="software-search-input"
          placeholder="メーカー・名称などで検索"
        />
      </div>

      <span
        v-if="isSavingOrder"
        class="software-order-saving"
      >
        <span class="software-saving-dot"></span>
        表示順を保存しています...
      </span>
    </div>

    <div
      v-if="errorMessage"
      class="software-error-message"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width="19"
        height="19"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5M12 16h.01" />
      </svg>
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
                ⠿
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
            <td class="software-sort-cell">
              {{ formatSortNo(item.sort_no) }}
            </td>

            <td class="software-action-column">
              <button
                type="button"
                class="software-edit-button"
                aria-label="編集"
                title="編集"
                @click.stop="openEditModal(item)"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M12 20h9" />
                  <path
                    d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"
                  />
                </svg>
              </button>
            </td>
          </tr>

          <tr v-if="!isLoading && filteredSoftwareList.length === 0">
            <td
              colspan="7"
              class="software-empty-message"
            >
              <div class="software-empty-content">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  width="30"
                  height="30"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-4-4" />
                </svg>
                <span>該当するソフトウェアがありません。</span>
              </div>
            </td>
          </tr>

          <tr v-if="isLoading">
            <td
              colspan="7"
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
