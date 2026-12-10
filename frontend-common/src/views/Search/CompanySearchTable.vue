<script setup lang="ts">
import { computed, ref } from "vue";

import {
  ChevronUp,
  ChevronDown,
} from "@lucide/vue";

import {
  useCompanyColumnResize,
} from "../../composables/useCompanyColumnResize";

import type {
  SortDirection,
} from "../../composables/useCompanySort";

import "./CompanySearchTable.css";

interface Company {
  id: string;
  name?: string;
  [key: string]: unknown;
}

interface CompanyColumn {
  key: string;
  label: string;
  width?: number;
}

const props = defineProps<{
  companies: Company[];
  columns: CompanyColumn[];
  selectedCompanyIds: string[];
  allSelected: boolean;
  sortKey: string;
  sortDirection: SortDirection;
  formatCell: (
    value: unknown,
    key: string
  ) => string;
  getCellLink: (
    company: Company,
    key: string
  ) => string | null;
}>();

const emit = defineEmits<{
  (
    event: "update:selectedCompanyIds",
    value: string[]
  ): void;

  (
    event: "update:allSelected",
    value: boolean
  ): void;

  (
    event: "update:columns",
    value: CompanyColumn[]
  ): void;

  (
    event: "resize-column",
    columnKey: string,
    width: number
  ): void;

  (
    event: "open-company",
    company: Company
  ): void;

  (
    event: "sort",
    columnKey: string,
    direction: SortDirection
  ): void;
}>();

// 選択された会社ID
const selectedIds = computed({
  get: () => props.selectedCompanyIds,

  set: (value: string[]) => {
    emit("update:selectedCompanyIds", value);
  },
});

// すべて選択
const allSelected = computed({
  get: () => props.allSelected,

  set: (value: boolean) => {
    emit("update:allSelected", value);
  },
});

// 列幅変更・自動調整
const {
  resizingColumnKey,
  startColumnResize,
  autoFitColumn,
} = useCompanyColumnResize({
  onResize: (columnKey, width) => {
    emit("resize-column", columnKey, width);
  },
});

// 列幅の表示設定
function getColumnStyle(
  column: CompanyColumn
) {
  if (
    typeof column.width !== "number" ||
    !Number.isFinite(column.width)
  ) {
    return {};
  }

  const width = `${column.width}px`;

  return {
    width,
    minWidth: width,
    maxWidth: width,
    boxSizing: "border-box" as const,
  };
}

// 契約終了年月の期限切れ判定
function isContractExpired(
  value: unknown,
  columnKey: string
): boolean {
  // 契約終了年月以外は対象外
  if (columnKey !== "software_end_date") {
    return false;
  }

  // 未設定は対象外
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return false;
  }

  // 一覧の表示形式を使用して年月を取得
  const endMonth = props
    .formatCell(value, columnKey)
    .trim()
    .replace("/", "-");

  // 正しい年月形式か確認
  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(endMonth)
  ) {
    return false;
  }

  // 日本時間の現在年月を取得
  const currentMonth =
    new Intl.DateTimeFormat("ja-JP", {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
    })
      .format(new Date())
      .replace("/", "-");

  // 契約終了月の翌月から期限切れ
  return endMonth < currentMonth;
}

// ラベル名の改行指定を変換
// バックスラッシュ+n、円マーク+nに対応
function formatColumnLabel(
  label: string
): string {
  return label.replace(
    /[\\¥￥]n/g,
    "\n"
  );
}

// ドラッグ中の列
const draggingColumnKey = ref<string | null>(
  null
);

// ドロップ先の列
const dropTargetColumnKey = ref<string | null>(
  null
);

// ドロップ位置
const dropPosition = ref<"before" | "after" | null>(
  null
);

// 並び替えを実行
function sortColumn(
  columnKey: string,
  direction: SortDirection
): void {
  if (
    resizingColumnKey.value !== null ||
    draggingColumnKey.value !== null
  ) {
    return;
  }

  emit("sort", columnKey, direction);
}

// 現在の並び替え状態
function isSortActive(
  columnKey: string,
  direction: SortDirection
): boolean {
  return (
    props.sortKey === columnKey &&
    props.sortDirection === direction
  );
}

// アクセシビリティ用の並び替え状態
function getAriaSort(
  columnKey: string
): "ascending" | "descending" | "none" {
  if (props.sortKey !== columnKey) {
    return "none";
  }

  return props.sortDirection === "asc"
    ? "ascending"
    : "descending";
}

// 列のドラッグ開始
function handleColumnDragStart(
  event: DragEvent,
  columnKey: string
): void {
  // 列幅変更中は列移動を禁止
  if (resizingColumnKey.value !== null) {
    event.preventDefault();
    return;
  }

  draggingColumnKey.value = columnKey;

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

// ドロップ位置を判定
function getDropPosition(
  event: DragEvent
): "before" | "after" {
  const target = event.currentTarget;

  if (!(target instanceof HTMLElement)) {
    return "before";
  }

  const rect = target.getBoundingClientRect();

  const center = rect.left + rect.width / 2;

  return event.clientX < center
    ? "before"
    : "after";
}

// 列のドラッグ中
function handleColumnDragOver(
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
function handleColumnDragLeave(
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

// 列のドロップ
function handleColumnDrop(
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
    resetColumnDrag();
    return;
  }

  const position = getDropPosition(event);

  const columns = [...props.columns];

  const sourceIndex = columns.findIndex(
    (column) => column.key === sourceColumnKey
  );

  if (sourceIndex === -1) {
    resetColumnDrag();
    return;
  }

  const [movingColumn] = columns.splice(
    sourceIndex,
    1
  );

  if (!movingColumn) {
    resetColumnDrag();
    return;
  }

  const targetIndex = columns.findIndex(
    (column) => column.key === targetColumnKey
  );

  if (targetIndex === -1) {
    resetColumnDrag();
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

  emit("update:columns", columns);

  resetColumnDrag();
}

// ドラッグ状態を初期化
function resetColumnDrag(): void {
  draggingColumnKey.value = null;
  dropTargetColumnKey.value = null;
  dropPosition.value = null;
}

// 列ヘッダーの表示状態
function getColumnClass(
  columnKey: string
) {
  return {
    "company-search-column-draggable": true,

    "company-search-column-dragging":
      draggingColumnKey.value === columnKey,

    "company-search-column-drop-before":
      dropTargetColumnKey.value === columnKey &&
      dropPosition.value === "before",

    "company-search-column-drop-after":
      dropTargetColumnKey.value === columnKey &&
      dropPosition.value === "after",

    "company-search-column-resizing":
      resizingColumnKey.value === columnKey,
  };
}

// 外部検索リンクの説明
function getLinkTitle(
  columnKey: string
): string {
  switch (columnKey) {
    case "name":
      return "会社詳細を開く";

    case "address1":
    case "address2":
      return "Google Mapsで住所を表示";

    case "tel":
      return "電話番号でGoogle検索";

    default:
      return "";
  }
}

// ダブルクリックによるリンクの重複起動防止
function handleLinkClick(
  event: MouseEvent
): void {
  if (event.detail > 1) {
    event.preventDefault();
  }
}

// 会社明細を開く
function openCompany(
  company: Company
): void {
  emit("open-company", company);
}
</script>

<template>
  <div class="company-search-table-wrapper">
    <table
      class="company-search-table"
      :class="{
        'company-search-table-resizing':
          resizingColumnKey !== null,
      }"
    >
      <!-- 一覧ヘッダー -->
      <thead>
        <tr>
          <!-- 選択チェックボックス -->
          <th class="company-search-checkbox-column">
            <input
              v-model="allSelected"
              type="checkbox"
              :disabled="companies.length === 0"
              aria-label="表示中の会社をすべて選択"
            />
          </th>

          <!-- 各項目のヘッダー -->
          <th
            v-for="column in columns"
            :key="column.key"
            :class="getColumnClass(column.key)"
            :style="getColumnStyle(column)"
            :aria-sort="getAriaSort(column.key)"
            :draggable="resizingColumnKey === null"
            :title="
              `${formatColumnLabel(column.label)}：ドラッグで列を移動`
            "
            @dragstart="
              handleColumnDragStart(
                $event,
                column.key
              )
            "
            @dragover="
              handleColumnDragOver(
                $event,
                column.key
              )
            "
            @dragleave="
              handleColumnDragLeave(
                $event,
                column.key
              )
            "
            @drop="
              handleColumnDrop(
                $event,
                column.key
              )
            "
            @dragend="resetColumnDrag"
          >
            <!-- 列ラベル・並び替え -->
            <div class="company-search-column-heading">

              <!-- 列ラベル -->
              <span class="company-search-column-label">
                {{ formatColumnLabel(column.label) }}
              </span>

              <!-- 並び替えボタン -->
              <div
                class="company-search-column-sort"
                draggable="false"
                @dragstart.stop.prevent
                @pointerdown.stop
                @dblclick.stop
              >
                <!-- 昇順ボタン -->
                <button
                  type="button"
                  class="company-search-sort-button"
                  :class="{
                    active: isSortActive(
                      column.key,
                      'asc'
                    ),
                  }"
                  :aria-pressed="
                    isSortActive(column.key, 'asc')
                  "
                  :aria-label="
                    `${formatColumnLabel(column.label)}を昇順に並び替え`
                  "
                  title="昇順"
                  draggable="false"
                  @click.stop="
                    sortColumn(column.key, 'asc')
                  "
                >
                  <!-- アイコン：昇順 -->
                  <ChevronUp
                    :size="14"
                    aria-hidden="true"
                  />
                </button>

                <!-- 降順ボタン -->
                <button
                  type="button"
                  class="company-search-sort-button"
                  :class="{
                    active: isSortActive(
                      column.key,
                      'desc'
                    ),
                  }"
                  :aria-pressed="
                    isSortActive(column.key, 'desc')
                  "
                  :aria-label="
                    `${formatColumnLabel(column.label)}を降順に並び替え`
                  "
                  title="降順"
                  draggable="false"
                  @click.stop="
                    sortColumn(column.key, 'desc')
                  "
                >
                  <!-- アイコン：降順 -->
                  <ChevronDown
                    :size="14"
                    aria-hidden="true"
                  />
                </button>
              </div>

            </div>

            <!-- 列幅変更ハンドル -->
            <span
              class="company-search-column-resize-handle"
              draggable="false"
              title="ドラッグで列幅変更・ダブルクリックで自動調整"
              aria-hidden="true"
              @pointerdown.stop="
                startColumnResize(
                  $event,
                  column.key
                )
              "
              @dblclick.stop="
                autoFitColumn(
                  $event,
                  column.key
                )
              "
              @dragstart.stop.prevent
              @click.stop
            ></span>
          </th>
        </tr>
      </thead>

      <!-- 一覧データ -->
      <tbody>
        <tr
          v-for="company in companies"
          :key="company.id"
          @dblclick.stop="openCompany(company)"
        >
          <!-- 選択チェックボックス -->
          <td
            class="company-search-checkbox-column"
            @dblclick.stop
          >
            <input
              v-model="selectedIds"
              type="checkbox"
              :value="company.id"
              :aria-label="
                `${company.name ?? company.id}を選択`
              "
              @dblclick.stop
            />
          </td>

          <!-- 各項目のデータ -->
          <td
            v-for="column in columns"
            :key="column.key"
            :style="getColumnStyle(column)"
            :title="
              formatCell(
                company[column.key],
                column.key
              )
            "
          >

            <!-- 会社名・会社詳細を開く -->
            <a
              v-if="column.key === 'name'"
              href="#"
              class="company-search-cell-link"
              title="会社詳細を開く"
              @click.stop.prevent="openCompany(company)"
              @dblclick.stop.prevent
            >
              {{
                formatCell(
                  company[column.key],
                  column.key
                )
              }}
            </a>

            <!-- 外部検索リンク -->
            <a
              v-else-if="getCellLink(company, column.key)"
              class="company-search-cell-link"
              :href="
                getCellLink(company, column.key) ?? undefined
              "
              :title="getLinkTitle(column.key)"
              target="_blank"
              rel="noopener noreferrer"
              @click.stop="handleLinkClick"
              @dblclick.stop.prevent
            >
              {{
                formatCell(
                  company[column.key],
                  column.key
                )
              }}
            </a>

            <!-- 契約終了年月 -->
            <span
              v-else-if="column.key === 'software_end_date'"
              :class="{
                'contract-expired': isContractExpired(
                  company[column.key],
                  column.key
                ),
              }"
            >
              {{
                formatCell(
                  company[column.key],
                  column.key
                )
              }}
            </span>

            <!-- 通常の項目 -->
            <template v-else>
              {{
                formatCell(
                  company[column.key],
                  column.key
                )
              }}
            </template>
          </td>
        </tr>

        <!-- 該当データなし -->
        <tr v-if="companies.length === 0">
          <td
            :colspan="columns.length + 1"
            class="company-search-empty"
          >
            該当する会社がありません。
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
