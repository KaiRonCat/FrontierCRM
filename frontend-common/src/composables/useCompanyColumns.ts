import { computed, ref } from "vue";

// 会社検索一覧の列設定
export interface CompanyColumn {
  key: string;
  label: string;
  visible: boolean;
  width?: number;
}

// 保存・復元用の列設定
export interface CompanyColumnSetting {
  key: string;
  label?: string;
  visible: boolean;
  width?: number;
}

// 標準の列定義
const DEFAULT_COLUMNS: CompanyColumn[] = [
  { key: "name", label: "会社名", visible: true },
  { key: "kana", label: "フリガナ", visible: true },
  { key: "postal_code", label: "郵便番号", visible: true },
  { key: "address1", label: "住所1", visible: true },
  { key: "address2", label: "住所2", visible: true },
  { key: "tel", label: "電話番号", visible: true },
  { key: "fax", label: "FAX", visible: true },
  { key: "rep_name", label: "代表者名", visible: true },
  { key: "shitei_koujou", label: "指定工場", visible: true },
  { key: "ninshou_koujou", label: "認証工場", visible: true },
  { key: "shinkoukai", label: "整備振興会", visible: true },
  { key: "group_name", label: "グループ", visible: true },
  { key: "denwachou", label: "電話帳", visible: true },
  { key: "url", label: "URL", visible: true },
  { key: "rank", label: "ランク", visible: true },
  { key: "software_id", label: "ソフトID", visible: true },
  { key: "software_start_date", label: "ソフト開始日", visible: true },
  { key: "software_years", label: "ソフト年数", visible: true },
  { key: "software_end_date", label: "ソフト終了日", visible: true },
  { key: "b_software_id", label: "BソフトID", visible: true },
];

// 列幅の有効範囲
const MIN_COLUMN_WIDTH = 40;
const MAX_COLUMN_WIDTH = 2000;

// ラベル名の最大文字数
const MAX_LABEL_LENGTH = 50;

// 標準設定を取得
function createDefaultColumns(): CompanyColumn[] {
  return DEFAULT_COLUMNS.map(
    (column) => ({ ...column })
  );
}

// 標準ラベル名を取得
function getDefaultLabel(
  columnKey: string
): string {
  return (
    DEFAULT_COLUMNS.find(
      (column) => column.key === columnKey
    )?.label ?? columnKey
  );
}

// ラベル名の検証
function normalizeColumnLabel(
  value: unknown,
  defaultLabel: string
): string {
  if (typeof value !== "string") {
    return defaultLabel;
  }

  const label = value.trim();

  if (!label) {
    return defaultLabel;
  }

  return label.slice(0, MAX_LABEL_LENGTH);
}

// 列幅の検証
function normalizeColumnWidth(
  value: unknown
): number | undefined {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return undefined;
  }

  return Math.min(
    MAX_COLUMN_WIDTH,
    Math.max(
      MIN_COLUMN_WIDTH,
      Math.round(value)
    )
  );
}

export function useCompanyColumns() {
  // 現在の列設定
  const columns = ref<CompanyColumn[]>(
    createDefaultColumns()
  );

  // 初期設定
  const defaultColumns = computed(
    () => createDefaultColumns()
  );

  // 一覧に表示する列
  const visibleColumns = computed(() =>
    columns.value.filter(
      (column) => column.visible
    )
  );

  // 非表示の列
  const hiddenColumns = computed(() =>
    columns.value.filter(
      (column) => !column.visible
    )
  );

  // 全項目数
  const columnCount = computed(
    () => columns.value.length
  );

  // 表示項目数
  const visibleColumnCount = computed(
    () => visibleColumns.value.length
  );

  // 非表示項目数
  const hiddenColumnCount = computed(
    () => hiddenColumns.value.length
  );

  // 列設定の検証・補完
  function normalizeColumns(
    settings: CompanyColumnSetting[]
  ): CompanyColumn[] {
    const result: CompanyColumn[] = [];

    const usedKeys = new Set<string>();

    const masterColumns = new Map(
      DEFAULT_COLUMNS.map(
        (column) => [column.key, column]
      )
    );

    for (const setting of settings) {
      if (
        !setting ||
        typeof setting.key !== "string"
      ) {
        continue;
      }

      // 重複項目を除外
      if (usedKeys.has(setting.key)) {
        continue;
      }

      const master = masterColumns.get(
        setting.key
      );

      // 存在しない項目を除外
      if (!master) continue;

      const column: CompanyColumn = {
        key: master.key,

        // ユーザーが変更したラベル名
        label: normalizeColumnLabel(
          setting.label,
          master.label
        ),

        visible:
          typeof setting.visible === "boolean"
            ? setting.visible
            : master.visible,
      };

      const width = normalizeColumnWidth(
        setting.width
      );

      if (width !== undefined) {
        column.width = width;
      }

      result.push(column);

      usedKeys.add(column.key);
    }

    // 将来追加された項目を補完
    for (const master of DEFAULT_COLUMNS) {
      if (!usedKeys.has(master.key)) {
        result.push({ ...master });
      }
    }

    // 最低1項目は表示する
    if (
      result.length > 0 &&
      !result.some((column) => column.visible)
    ) {
      const firstColumn = result[0];

      if (firstColumn) {
        firstColumn.visible = true;
      }
    }

    return result;
  }

  // 設定画面から変更された列設定を反映
  function applyColumnSettings(
    settings: CompanyColumnSetting[]
  ): void {
    columns.value = normalizeColumns(settings);
  }

  // 一覧画面のドラッグによる並び替え
  function reorderVisibleColumns(
    reorderedColumns: { key: string }[]
  ): void {
    const currentVisibleColumns =
      visibleColumns.value;

    if (
      reorderedColumns.length !==
      currentVisibleColumns.length
    ) {
      return;
    }

    const visibleMap = new Map(
      currentVisibleColumns.map(
        (column) => [column.key, column]
      )
    );

    const usedKeys = new Set<string>();

    const reordered: CompanyColumn[] = [];

    for (const item of reorderedColumns) {
      if (usedKeys.has(item.key)) {
        return;
      }

      const column = visibleMap.get(item.key);

      if (!column) return;

      reordered.push(column);

      usedKeys.add(item.key);
    }

    let visibleIndex = 0;

    // 非表示項目の位置を維持し、
    // 表示項目だけを並び替える
    columns.value = columns.value.map(
      (column) => {
        if (!column.visible) {
          return column;
        }

        const nextColumn =
          reordered[visibleIndex];

        visibleIndex++;

        return nextColumn ?? column;
      }
    );
  }

  // 指定項目のラベル名を変更
  function setColumnLabel(
    columnKey: string,
    label: string
  ): boolean {
    const column = columns.value.find(
      (item) => item.key === columnKey
    );

    if (!column) return false;

    column.label = normalizeColumnLabel(
      label,
      getDefaultLabel(columnKey)
    );

    return true;
  }

  // 指定項目のラベル名を初期化
  function resetColumnLabel(
    columnKey: string
  ): void {
    const column = columns.value.find(
      (item) => item.key === columnKey
    );

    if (!column) return;

    column.label = getDefaultLabel(columnKey);
  }

  // すべてのラベル名を初期化
  function resetAllColumnLabels(): void {
    columns.value.forEach((column) => {
      column.label = getDefaultLabel(column.key);
    });
  }

  // 指定項目の表示・非表示
  function setColumnVisibility(
    columnKey: string,
    visible: boolean
  ): boolean {
    const column = columns.value.find(
      (item) => item.key === columnKey
    );

    if (!column) return false;

    // 最後の表示項目は非表示にしない
    if (
      !visible &&
      column.visible &&
      visibleColumnCount.value <= 1
    ) {
      return false;
    }

    column.visible = visible;

    return true;
  }

  // すべての項目を表示
  function showAllColumns(): void {
    columns.value.forEach((column) => {
      column.visible = true;
    });
  }

  // 列幅を変更
  function setColumnWidth(
    columnKey: string,
    width: number
  ): boolean {
    const column = columns.value.find(
      (item) => item.key === columnKey
    );

    if (!column) return false;

    const normalizedWidth =
      normalizeColumnWidth(width);

    if (normalizedWidth === undefined) {
      return false;
    }

    column.width = normalizedWidth;

    return true;
  }

  // 指定項目の列幅を初期化
  function resetColumnWidth(
    columnKey: string
  ): void {
    const column = columns.value.find(
      (item) => item.key === columnKey
    );

    if (!column) return;

    delete column.width;
  }

  // すべての列幅を初期化
  function resetAllColumnWidths(): void {
    columns.value.forEach((column) => {
      delete column.width;
    });
  }

  // 列設定を初期状態に戻す
  function resetColumns(): void {
    columns.value = createDefaultColumns();
  }

  // データベース保存用の設定を取得
  function getColumnSettings(): CompanyColumnSetting[] {
    return columns.value.map((column) => {
      const setting: CompanyColumnSetting = {
        key: column.key,
        label: column.label,
        visible: column.visible,
      };

      if (column.width !== undefined) {
        setting.width = column.width;
      }

      return setting;
    });
  }

  // 保存済みの列設定を復元
  function restoreColumnSettings(
    settings: unknown
  ): void {
    if (!Array.isArray(settings)) {
      resetColumns();
      return;
    }

    columns.value = normalizeColumns(
      settings as CompanyColumnSetting[]
    );
  }

  return {
    columns,
    defaultColumns,
    visibleColumns,
    hiddenColumns,
    columnCount,
    visibleColumnCount,
    hiddenColumnCount,
    getDefaultLabel,
    applyColumnSettings,
    reorderVisibleColumns,
    setColumnLabel,
    resetColumnLabel,
    resetAllColumnLabels,
    setColumnVisibility,
    showAllColumns,
    setColumnWidth,
    resetColumnWidth,
    resetAllColumnWidths,
    resetColumns,
    getColumnSettings,
    restoreColumnSettings,
  };
}
