<script setup lang="ts">
import { ref } from "vue";

// Lucideアイコン
import {
  List,       // 営業エリア一覧
  Grip,       // ドラッグ並び替え
  Plus,       // 新規作成・追加
  PencilLine, // 編集
  Save,       // 保存
} from "@lucide/vue";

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
          <!-- アイコン：営業エリア一覧 -->
          <List
            :size="20"
            :stroke-width="1.7"
            aria-hidden="true"
          />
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
          <!-- アイコン：ドラッグ並び替え -->
          <Grip
            :size="20"
            aria-hidden="true"
          />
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
          <!-- アイコン：営業エリアの編集 -->
          <PencilLine
            v-if="props.isEditing"
            :size="20"
            aria-hidden="true"
          />

          <!-- アイコン：営業エリアの新規作成 -->
          <Plus
            v-else
            :size="20"
            aria-hidden="true"
          />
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
        <!-- 編集時のみキャンセルを表示 -->
        <button
          v-if="props.isEditing"
          type="button"
          class="secondary-button"
          :disabled="props.saving"
          @click="emit('new-area')"
        >
          キャンセル
        </button>

        <button
          type="button"
          class="primary-button"
          :disabled="props.saving || !props.areaName.trim()"
          @click="emit('save-area')"
        >
          <!-- アイコン：保存 -->
          <Save
            v-if="props.isEditing"
            :size="18"
            aria-hidden="true"
          />

          <!-- アイコン：追加 -->
          <Plus
            v-else
            :size="18"
            aria-hidden="true"
          />

          {{ props.isEditing ? "保存" : "追加" }}
        </button>
      </div>
    </div>
  </section>
</template>