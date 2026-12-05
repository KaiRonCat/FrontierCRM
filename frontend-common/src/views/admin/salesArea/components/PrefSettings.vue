<script setup lang="ts">
import { computed, ref, watch } from "vue";

// Lucideアイコン
import {
  MapPin,   // 都道府県
  Settings, // 表示設定
  List,     // モーダルタイトル
  Save,     // 保存
  Grip,     // ドラッグ並び替え
} from "@lucide/vue";

import "./PrefSettings.css";

type Prefecture = {
  code: string;
  name: string;
};

const props = defineProps<{
  prefectures: Prefecture[];
  modelValue: string;
  visibleCodes: string[];
  prefectureOrder: string[];
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
  (
    e: "save-settings",
    value: { visibleCodes: string[]; prefectureOrder: string[] }
  ): void;
}>();

const isOpen = ref(false);
const draftVisibleCodes = ref<string[]>([]);
const draftOrder = ref<string[]>([]);
const draggingCode = ref<string | null>(null);

const orderedPrefectures = computed(() => {
  const byCode = new Map(props.prefectures.map((p) => [p.code, p]));
  const ordered = props.prefectureOrder
    .map((code) => byCode.get(code))
    .filter((p): p is Prefecture => Boolean(p));

  for (const prefecture of props.prefectures) {
    if (!props.prefectureOrder.includes(prefecture.code)) {
      ordered.push(prefecture);
    }
  }

  return ordered;
});

const selectablePrefectures = computed(() =>
  orderedPrefectures.value.filter((prefecture) =>
    props.visibleCodes.includes(prefecture.code)
  )
);

watch(isOpen, (open) => {
  if (open) {
    draftVisibleCodes.value = [...props.visibleCodes];
    draftOrder.value = props.prefectureOrder.length
      ? [...props.prefectureOrder]
      : props.prefectures.map((p) => p.code);
  }
});

function getDraftPrefectures() {
  const byCode = new Map(props.prefectures.map((p) => [p.code, p]));
  const ordered = draftOrder.value
    .map((code) => byCode.get(code))
    .filter((p): p is Prefecture => Boolean(p));

  for (const prefecture of props.prefectures) {
    if (!draftOrder.value.includes(prefecture.code)) {
      ordered.push(prefecture);
    }
  }

  return ordered;
}

function isVisible(code: string) {
  return draftVisibleCodes.value.includes(code);
}

function toggleVisibility(code: string) {
  if (isVisible(code)) {
    draftVisibleCodes.value = draftVisibleCodes.value.filter(
      (item) => item !== code
    );
  } else {
    draftVisibleCodes.value.push(code);
  }
}

function startDrag(code: string) {
  draggingCode.value = code;
}

function dropOn(targetCode: string) {
  const sourceCode = draggingCode.value;
  if (!sourceCode || sourceCode === targetCode) return;

  const order = [...draftOrder.value];
  const sourceIndex = order.indexOf(sourceCode);
  const targetIndex = order.indexOf(targetCode);

  if (sourceIndex < 0 || targetIndex < 0) return;

  order.splice(sourceIndex, 1);
  order.splice(targetIndex, 0, sourceCode);

  draftOrder.value = order;
  draggingCode.value = null;
}

function saveSettings() {
  emit("save-settings", {
    visibleCodes: [...draftVisibleCodes.value],
    prefectureOrder: [...draftOrder.value],
  });
  isOpen.value = false;
}
</script>

<template>
  <div class="prefecture-settings">
    <div class="prefecture-settings-label">
      <span class="prefecture-settings-icon" aria-hidden="true">
        <!-- アイコン：都道府県 -->
        <MapPin
          :size="20"
          :stroke-width="1.7"
          aria-hidden="true"
        />
      </span>
      <label for="sales-prefecture">都道府県</label>
    </div>

    <div class="prefecture-select-row">
      <select
        id="sales-prefecture"
        :value="props.modelValue"
        @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
      >
        <option
          v-for="prefecture in selectablePrefectures"
          :key="prefecture.code"
          :value="prefecture.code"
        >
          {{ prefecture.name }}
        </option>
      </select>

      <button
        type="button"
        class="prefecture-edit-button"
        @click="isOpen = true"
      >
        <!-- アイコン：表示設定 -->
        <Settings
          :size="18"
          :stroke-width="1.7"
          aria-hidden="true"
        />
        表示設定
      </button>
    </div>

    <div v-if="isOpen" class="prefecture-modal-backdrop">
      <section
        class="prefecture-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prefecture-modal-title"
      >
        <header class="prefecture-modal-header">
          <div class="prefecture-modal-title">
            <span class="prefecture-modal-title-icon" aria-hidden="true">
              <!-- アイコン：モーダルタイトル -->
              <List
                :size="20"
                :stroke-width="1.7"
                aria-hidden="true"
              />
            </span>
            <h2 id="prefecture-modal-title">都道府県の表示・並び替え</h2>
          </div>

          <div class="prefecture-modal-actions">
            <button
              type="button"
              class="prefecture-cancel-button"
              @click="isOpen = false"
            >
              キャンセル
            </button>

            <button
              type="button"
              class="prefecture-save-button"
              @click="saveSettings"
            >
              <!-- アイコン：保存 -->
              <Save
                :size="18"
                :stroke-width="1.7"
                aria-hidden="true"
              />
              保存
            </button>
          </div>
        </header>

        <p class="prefecture-modal-description">
          項目をドラッグして順番を変更できます。チェックを外すと通常の選択欄に表示されません。
        </p>

        <ul class="prefecture-edit-list">
          <li
            v-for="prefecture in getDraftPrefectures()"
            :key="prefecture.code"
            draggable="true"
            @dragstart="startDrag(prefecture.code)"
            @dragover.prevent
            @drop.prevent="dropOn(prefecture.code)"
            @dragend="draggingCode = null"
            :class="{ dragging: draggingCode === prefecture.code }"
          >
            <span class="drag-handle" aria-hidden="true">
              <!-- アイコン：ドラッグ並び替え -->
              <Grip
                :size="20"
                aria-hidden="true"
              />
            </span>

            <span class="prefecture-name">{{ prefecture.name }}</span>

            <label class="toggle-switch">
              <input
                type="checkbox"
                :checked="isVisible(prefecture.code)"
                @change="toggleVisibility(prefecture.code)"
              />
              <span class="toggle-slider"></span>
            </label>
            <span class="prefecture-visibility-label">
              {{ isVisible(prefecture.code) ? "表示" : "非表示" }}
            </span>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>