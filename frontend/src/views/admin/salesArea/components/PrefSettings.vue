<script setup lang="ts">
import { computed, ref, watch } from "vue";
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
        <svg viewBox="0 0 24 24" fill="none">
          <path
            d="M12 21s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12Z"
            stroke="currentColor"
            stroke-width="1.7"
          />
          <circle
            cx="12"
            cy="9"
            r="2.3"
            stroke="currentColor"
            stroke-width="1.7"
          />
        </svg>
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
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"
            stroke="currentColor"
            stroke-width="1.7"
          />
          <path
            d="m19.4 13.5 1.1.9-1.5 2.6-1.4-.5a7.7 7.7 0 0 1-1.5.9l-.2 1.5h-3l-.3-1.5a7.7 7.7 0 0 1-1.5-.9l-1.4.5-1.5-2.6 1.1-.9a7 7 0 0 1 0-1.8l-1.1-.9 1.5-2.6 1.4.5a7.7 7.7 0 0 1 1.5-.9l.3-1.5h3l.2 1.5a7.7 7.7 0 0 1 1.5.9l1.4-.5 1.5 2.6-1.1.9a7 7 0 0 1 0 1.8Z"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linejoin="round"
          />
        </svg>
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
            <span class="drag-handle" aria-hidden="true">⠿</span>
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