<script setup lang="ts">
import { computed, ref, watch } from "vue";

import {
  Settings,     // 設定
  X,            // 閉じる
  GripVertical, // ドラッグハンドル
  ArrowUp,      // 上へ移動
  ArrowDown,    // 下へ移動
  RotateCcw,    // 初期設定に戻す
} from "@lucide/vue";

import type {
  CompanyColumn,
} from "../../composables/useCompanyColumns";

import "./CompanySearchSettings.css";

const props = defineProps<{
  modelValue: boolean;
  columns: CompanyColumn[];
  defaultColumns: CompanyColumn[];
}>();

const emit = defineEmits<{
  (
    event: "update:modelValue",
    value: boolean
  ): void;

  (
    event: "save",
    columns: CompanyColumn[]
  ): void;
}>();

// 編集用の列設定
const draftColumns = ref<CompanyColumn[]>([]);

// 選択中の項目
const selectedColumnKey = ref<string | null>(null);

// ドラッグ中の項目
const draggingColumnKey = ref<string | null>(null);

// ドロップ先の項目
const dropTargetColumnKey = ref<string | null>(null);

// ドロップ位置
const dropPosition = ref<"before" | "after" | null>(
  null
);

// 標準項目名
const defaultLabels = computed(() =>
  new Map(
    props.defaultColumns.map(
      (column) => [column.key, column.label]
    )
  )
);

// 標準項目名を取得
function getDefaultLabel(
  columnKey: string
): string {
  return (
    defaultLabels.value.get(columnKey) ??
    columnKey
  );
}

// 表示項目数
const visibleCount = computed(() =>
  draftColumns.value.filter(
    (column) => column.visible
  ).length
);

// 選択中の項目位置
const selectedIndex = computed(() =>
  draftColumns.value.findIndex(
    (column) =>
      column.key === selectedColumnKey.value
  )
);

// 上へ移動できるか
const canMoveUp = computed(
  () => selectedIndex.value > 0
);

// 下へ移動できるか
const canMoveDown = computed(
  () =>
    selectedIndex.value >= 0 &&
    selectedIndex.value <
      draftColumns.value.length - 1
);

// 設定画面を開いたときに現在の設定をコピー
watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;

    draftColumns.value = props.columns.map(
      (column) => ({ ...column })
    );

    selectedColumnKey.value =
      draftColumns.value[0]?.key ?? null;

    resetDrag();
  },
  { immediate: true }
);

// 項目を選択
function selectColumn(
  columnKey: string
): void {
  selectedColumnKey.value = columnKey;
}

// 表示・非表示切り替え
function toggleColumn(
  columnKey: string
): void {
  const column = draftColumns.value.find(
    (item) => item.key === columnKey
  );

  if (!column) return;

  // 最低1項目は表示する
  if (
    column.visible &&
    visibleCount.value <= 1
  ) {
    return;
  }

  column.visible = !column.visible;
}

// すべて表示
function showAllColumns(): void {
  draftColumns.value.forEach((column) => {
    column.visible = true;
  });
}

// 選択項目を上下に移動
function moveSelectedColumn(
  direction: -1 | 1
): void {
  const index = selectedIndex.value;
  const nextIndex = index + direction;

  if (
    index < 0 ||
    nextIndex < 0 ||
    nextIndex >= draftColumns.value.length
  ) {
    return;
  }

  const columns = [...draftColumns.value];

  const [column] = columns.splice(index, 1);

  if (!column) return;

  columns.splice(nextIndex, 0, column);

  draftColumns.value = columns;
}

// 初期設定に戻す
function resetColumns(): void {
  draftColumns.value = props.defaultColumns.map(
    (column) => ({ ...column })
  );

  selectedColumnKey.value =
    draftColumns.value[0]?.key ?? null;

  resetDrag();
}

// ドラッグ開始
function handleDragStart(
  event: DragEvent,
  columnKey: string
): void {
  draggingColumnKey.value = columnKey;
  selectedColumnKey.value = columnKey;

  dropTargetColumnKey.value = null;
  dropPosition.value = null;

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";

    event.dataTransfer.setData(
      "text/plain",
      columnKey
    );
  }
}

// ドロップ位置の判定
function getDropPosition(
  event: DragEvent
): "before" | "after" {
  const target = event.currentTarget;

  if (!(target instanceof HTMLElement)) {
    return "before";
  }

  const rect = target.getBoundingClientRect();

  const center = rect.top + rect.height / 2;

  return event.clientY < center
    ? "before"
    : "after";
}

// ドラッグ中の移動
function handleDragOver(
  event: DragEvent,
  columnKey: string
): void {
  if (!draggingColumnKey.value) return;

  event.preventDefault();

  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = "move";
  }

  if (draggingColumnKey.value === columnKey) {
    dropTargetColumnKey.value = null;
    dropPosition.value = null;
    return;
  }

  dropTargetColumnKey.value = columnKey;
  dropPosition.value = getDropPosition(event);
}

// ドロップ先から離れたとき
function handleDragLeave(
  event: DragEvent,
  columnKey: string
): void {
  const target = event.currentTarget;
  const relatedTarget = event.relatedTarget;

  if (
    target instanceof HTMLElement &&
    relatedTarget instanceof Node &&
    target.contains(relatedTarget)
  ) {
    return;
  }

  if (dropTargetColumnKey.value === columnKey) {
    dropTargetColumnKey.value = null;
    dropPosition.value = null;
  }
}

// ドラッグ＆ドロップによる並び替え
function handleDrop(
  event: DragEvent,
  targetColumnKey: string
): void {
  event.preventDefault();

  const sourceColumnKey =
    draggingColumnKey.value;

  if (
    !sourceColumnKey ||
    sourceColumnKey === targetColumnKey
  ) {
    resetDrag();
    return;
  }

  const position = getDropPosition(event);

  const columns = [...draftColumns.value];

  const sourceIndex = columns.findIndex(
    (column) => column.key === sourceColumnKey
  );

  if (sourceIndex === -1) {
    resetDrag();
    return;
  }

  const [movingColumn] = columns.splice(
    sourceIndex,
    1
  );

  if (!movingColumn) {
    resetDrag();
    return;
  }

  const targetIndex = columns.findIndex(
    (column) => column.key === targetColumnKey
  );

  if (targetIndex === -1) {
    resetDrag();
    return;
  }

  const insertIndex =
    position === "after"
      ? targetIndex + 1
      : targetIndex;

  columns.splice(
    insertIndex,
    0,
    movingColumn
  );

  draftColumns.value = columns;

  resetDrag();
}

// ドラッグ状態を初期化
function resetDrag(): void {
  draggingColumnKey.value = null;
  dropTargetColumnKey.value = null;
  dropPosition.value = null;
}

// 項目の表示状態
function getColumnClass(
  column: CompanyColumn
) {
  return {
    selected:
      selectedColumnKey.value === column.key,

    hidden:
      !column.visible,

    dragging:
      draggingColumnKey.value === column.key,

    "drop-before":
      dropTargetColumnKey.value === column.key &&
      dropPosition.value === "before",

    "drop-after":
      dropTargetColumnKey.value === column.key &&
      dropPosition.value === "after",
  };
}

// キャンセル
function cancel(): void {
  resetDrag();

  emit("update:modelValue", false);
}

// 設定を保存
function save(): void {
  if (visibleCount.value === 0) return;

  const settings = draftColumns.value.map(
    (column) => ({
      ...column,

      // 空欄の場合は標準項目名に戻す
      // 改行指定の \n は文字列として保持する
      label:
        column.label.trim() ||
        getDefaultLabel(column.key),
    })
  );

  emit("save", settings);

  emit("update:modelValue", false);
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      class="company-search-settings-overlay"
    >
      <section
        class="company-search-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="company-search-settings-title"
        @keydown.esc.stop="cancel"
      >
        <!-- ヘッダー -->
        <header class="company-search-settings-header">
          <div class="company-search-settings-title">
            <!-- アイコン：設定 -->
            <Settings
              :size="22"
              aria-hidden="true"
            />

            <h2 id="company-search-settings-title">
              一覧表示設定
            </h2>
          </div>

          <button
            type="button"
            class="company-search-settings-close"
            aria-label="設定画面を閉じる"
            @click="cancel"
          >
            <!-- アイコン：閉じる -->
            <X
              :size="22"
              aria-hidden="true"
            />
          </button>
        </header>

        <!-- 設定内容 -->
        <div class="company-search-settings-body">
          <p class="company-search-settings-description">
            表示する項目・ラベル名・並び順を設定してください。
          </p>

          <!-- ラベル名の入力説明 -->
          <p class="company-search-settings-label-help">
            ラベル名に
            <code>\n</code>
            を入力すると改行できます。
            空欄の場合は標準項目名に戻ります。
          </p>

          <!-- 表示項目数・一括操作 -->
          <div class="company-search-settings-toolbar">
            <span>
              表示項目：
              {{ visibleCount }} /
              {{ draftColumns.length }}
            </span>

            <button
              type="button"
              class="company-search-settings-show-all"
              :disabled="
                visibleCount === draftColumns.length
              "
              @click="showAllColumns"
            >
              すべて表示
            </button>
          </div>

          <div class="company-search-settings-content">
            <!-- 項目一覧 -->
            <div class="company-search-settings-list">
              <div class="company-search-settings-list-header">
                <span>標準項目名</span>

                <span>表示ラベル名</span>

                <span>表示／非表示</span>
              </div>

              <div class="company-search-settings-list-body">
                <div
                  v-for="column in draftColumns"
                  :key="column.key"
                  class="company-search-settings-row"
                  :class="getColumnClass(column)"
                  @click="selectColumn(column.key)"
                  @dragover="
                    handleDragOver(
                      $event,
                      column.key
                    )
                  "
                  @dragleave="
                    handleDragLeave(
                      $event,
                      column.key
                    )
                  "
                  @drop="
                    handleDrop(
                      $event,
                      column.key
                    )
                  "
                >
                  <!-- 標準項目名・ドラッグハンドル -->
                  <button
                    type="button"
                    class="company-search-settings-item"
                    draggable="true"
                    :aria-pressed="
                      selectedColumnKey === column.key
                    "
                    :title="
                      `${getDefaultLabel(column.key)}：ドラッグで移動`
                    "
                    @click.stop="
                      selectColumn(column.key)
                    "
                    @dragstart="
                      handleDragStart(
                        $event,
                        column.key
                      )
                    "
                    @dragend="resetDrag"
                  >
                    <!-- アイコン：ドラッグハンドル -->
                    <GripVertical
                      :size="20"
                      aria-hidden="true"
                    />

                    <span>
                      {{ getDefaultLabel(column.key) }}
                    </span>
                  </button>

                  <!-- 表示ラベル名 -->
                  <div class="company-search-settings-label-field">
                    <input
                      v-model="column.label"
                      type="text"
                      class="company-search-settings-label-input"
                      maxlength="50"
                      autocomplete="off"
                      spellcheck="false"
                      :placeholder="
                        getDefaultLabel(column.key)
                      "
                      :aria-label="
                        `${getDefaultLabel(column.key)}の表示ラベル名`
                      "
                      @focus="selectColumn(column.key)"
                      @click.stop
                    />
                  </div>

                  <!-- 表示・非表示トグル -->
                  <button
                    type="button"
                    class="company-search-settings-toggle"
                    :class="{
                      active: column.visible
                    }"
                    role="switch"
                    :aria-checked="column.visible"
                    :aria-label="
                      `${getDefaultLabel(column.key)}の表示`
                    "
                    :disabled="
                      column.visible &&
                      visibleCount <= 1
                    "
                    @click.stop="
                      toggleColumn(column.key)
                    "
                  >
                    <span
                      class="company-search-settings-toggle-label"
                    >
                      {{
                        column.visible
                          ? "表示"
                          : "非表示"
                      }}
                    </span>

                    <span
                      class="company-search-settings-toggle-track"
                      aria-hidden="true"
                    >
                      <span
                        class="company-search-settings-toggle-thumb"
                      ></span>
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <!-- 上下移動ボタン -->
            <div class="company-search-settings-move-buttons">
              <button
                type="button"
                :disabled="!canMoveUp"
                @click="moveSelectedColumn(-1)"
              >
                <!-- アイコン：上へ移動 -->
                <ArrowUp
                  :size="18"
                  aria-hidden="true"
                />

                上へ
              </button>

              <button
                type="button"
                :disabled="!canMoveDown"
                @click="moveSelectedColumn(1)"
              >
                <!-- アイコン：下へ移動 -->
                <ArrowDown
                  :size="18"
                  aria-hidden="true"
                />

                下へ
              </button>
            </div>
          </div>
        </div>

        <!-- フッター -->
        <footer class="company-search-settings-footer">
          <button
            type="button"
            class="company-search-settings-reset"
            @click="resetColumns"
          >
            <!-- アイコン：初期設定に戻す -->
            <RotateCcw
              :size="18"
              aria-hidden="true"
            />

            初期設定に戻す
          </button>

          <div class="company-search-settings-footer-actions">
            <button
              type="button"
              class="company-search-settings-cancel"
              @click="cancel"
            >
              キャンセル
            </button>

            <button
              type="button"
              class="company-search-settings-save"
              :disabled="visibleCount === 0"
              @click="save"
            >
              保存
            </button>
          </div>
        </footer>
      </section>
    </div>
  </Teleport>
</template>
