<script setup lang="ts">
import { ref } from "vue";
import "./AreaList.css";

type SalesArea = {
  id: string;
  prefecture_code: string;
  name: string;
  memo?: string;
  enabled: boolean;
  sort_order?: number;
};

const props = defineProps<{
  areas: SalesArea[];
  selectedAreaId: string;
  areaName: string;
  isEditing: boolean;
  saving: boolean;
}>();

const emit = defineEmits<{
  (e: "select-area", area: SalesArea): void;
  (e: "update:areaName", value: string): void;
  (e: "new-area"): void;
  (e: "save-area"): void;
  (e: "reorder-area", draggedArea: SalesArea, targetArea: SalesArea): void;
  (e: "toggle-area", area: SalesArea): void;
}>();

const draggingArea = ref<SalesArea | null>(null);

function startDrag(area: SalesArea) {
  draggingArea.value = area;
}

function dropArea(targetArea: SalesArea) {
  const sourceArea = draggingArea.value;
  draggingArea.value = null;

  if (!sourceArea || sourceArea.id === targetArea.id) return;

  emit("reorder-area", sourceArea, targetArea);
}

function endDrag() {
  draggingArea.value = null;
}
</script>

<template>
  <section class="area-column">
    <div class="column-heading">
      <div class="column-heading-title">
        <span class="section-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path
              d="M4 5.5h16v13H4z"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linejoin="round"
            />
            <path
              d="M8 9h8M8 13h5"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
            />
          </svg>
        </span>
        <h2>営業エリア</h2>
      </div>
      <span>{{ props.areas.length }}件</span>
    </div>

    <div class="area-list">
      <div
        v-for="area in props.areas"
        :key="area.id"
        class="area-list-item"
        :class="{
          selected: area.id === props.selectedAreaId,
          dragging: draggingArea?.id === area.id
        }"
        @dragover.prevent
        @drop.prevent="dropArea(area)"
      >
        <span
          class="area-drag-handle"
          draggable="true"
          title="ドラッグして並び替え"
          @dragstart.stop="startDrag(area)"
          @dragend="endDrag"
        >
          ⠿
        </span>

        <button
          type="button"
          class="area-select-button"
          @click="emit('select-area', area)"
        >
          {{ area.name }}
        </button>

        <div class="area-item-actions">
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="area.enabled"
              @change="emit('toggle-area', area)"
            />
            <span class="toggle-slider"></span>
          </label>
          <span>{{ area.enabled ? "有効" : "無効" }}</span>
        </div>
      </div>

      <p v-if="props.areas.length === 0" class="empty-message">
        営業エリアがありません。
      </p>
    </div>

    <div class="area-edit-form">
      <div class="area-edit-heading">
        <span class="area-edit-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path
              d="M12 5v14M5 12h14"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
            />
          </svg>
        </span>
        <h3>
          {{ props.isEditing ? "営業エリアの編集" : "営業エリアの新規作成" }}
        </h3>
      </div>

      <label for="area-name">営業エリア名</label>
      <input
        id="area-name"
        type="text"
        :value="props.areaName"
        placeholder="営業エリア名"
        @input="emit('update:areaName', ($event.target as HTMLInputElement).value)"
      />

      <div class="area-form-actions">
        <button
          type="button"
          class="primary-button"
          :disabled="props.saving || !props.areaName.trim()"
          @click="emit('save-area')"
        >
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M5 4h12l3 3v13H4V4h1Z"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linejoin="round"
            />
            <path
              d="M8 4v6h8V4M8 20v-6h8v6"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linejoin="round"
            />
          </svg>
          {{ props.isEditing ? "保存" : "追加" }}
        </button>

        <button
          type="button"
          class="secondary-button"
          @click="emit('new-area')"
        >
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 5v14M5 12h14"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
            />
          </svg>
          新規作成
        </button>
      </div>
    </div>
  </section>
</template>