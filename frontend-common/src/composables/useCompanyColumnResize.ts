import {
  ref,
  onBeforeUnmount,
} from "vue";

interface ResizeOptions {
  onResize: (
    columnKey: string,
    width: number
  ) => void;
}

export function useCompanyColumnResize(
  options: ResizeOptions
) {
  // 列幅の制限
  const MIN_WIDTH = 40;
  const MAX_WIDTH = 2000;

  // 幅変更中の列
  const resizingColumnKey = ref<string | null>(
    null
  );

  let startX = 0;
  let startWidth = 0;

  let activeHandle: HTMLElement | null = null;
  let activePointerId: number | null = null;

  let previousCursor = "";
  let previousUserSelect = "";

  // 列幅を制限範囲内に収める
  function normalizeWidth(
    width: number
  ): number {
    return Math.min(
      MAX_WIDTH,
      Math.max(
        MIN_WIDTH,
        Math.round(width)
      )
    );
  }

  // 列幅変更開始
  function startColumnResize(
    event: PointerEvent,
    columnKey: string
  ): void {
    if (event.button !== 0) return;

    const handle = event.currentTarget;

    if (!(handle instanceof HTMLElement)) {
      return;
    }

    const header = handle.closest("th");

    if (!header) return;

    event.preventDefault();
    event.stopPropagation();

    stopColumnResize();

    resizingColumnKey.value = columnKey;

    startX = event.clientX;
    startWidth =
      header.getBoundingClientRect().width;

    activeHandle = handle;
    activePointerId = event.pointerId;

    previousCursor =
      document.body.style.cursor;

    previousUserSelect =
      document.body.style.userSelect;

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    handle.setPointerCapture(
      event.pointerId
    );

    window.addEventListener(
      "pointermove",
      handleColumnResize
    );

    window.addEventListener(
      "pointerup",
      finishColumnResize
    );

    window.addEventListener(
      "pointercancel",
      finishColumnResize
    );

    window.addEventListener(
      "blur",
      stopColumnResize
    );
  }

  // ドラッグによる列幅変更
  function handleColumnResize(
    event: PointerEvent
  ): void {
    if (
      resizingColumnKey.value === null ||
      event.pointerId !== activePointerId
    ) {
      return;
    }

    const difference =
      event.clientX - startX;

    const width = normalizeWidth(
      startWidth + difference
    );

    options.onResize(
      resizingColumnKey.value,
      width
    );
  }

  // ポインター操作終了
  function finishColumnResize(
    event: PointerEvent
  ): void {
    if (
      event.pointerId !== activePointerId
    ) {
      return;
    }

    stopColumnResize();
  }

  // 列幅変更終了
  function stopColumnResize(): void {
    if (
      resizingColumnKey.value !== null
    ) {
      document.body.style.cursor =
        previousCursor;

      document.body.style.userSelect =
        previousUserSelect;
    }

    if (
      activeHandle &&
      activePointerId !== null &&
      activeHandle.hasPointerCapture(
        activePointerId
      )
    ) {
      activeHandle.releasePointerCapture(
        activePointerId
      );
    }

    resizingColumnKey.value = null;
    activeHandle = null;
    activePointerId = null;

    window.removeEventListener(
      "pointermove",
      handleColumnResize
    );

    window.removeEventListener(
      "pointerup",
      finishColumnResize
    );

    window.removeEventListener(
      "pointercancel",
      finishColumnResize
    );

    window.removeEventListener(
      "blur",
      stopColumnResize
    );
  }

  // 文字列の表示に必要な幅を測定
  function measureTextWidth(
    text: string,
    element: HTMLElement
  ): number {
    const canvas =
      document.createElement("canvas");

    const context =
      canvas.getContext("2d");

    if (!context) return 0;

    const style =
      window.getComputedStyle(element);

    context.font = [
      style.fontStyle,
      style.fontWeight,
      style.fontSize,
      style.fontFamily,
    ].join(" ");

    const lines = text.split("\n");

    const textWidth = Math.max(
      0,
      ...lines.map(
        (line) =>
          context.measureText(line).width
      )
    );

    return (
      textWidth +
      (parseFloat(style.paddingLeft) || 0) +
      (parseFloat(style.paddingRight) || 0) +
      (parseFloat(style.borderLeftWidth) || 0) +
      (parseFloat(style.borderRightWidth) || 0)
    );
  }

  // ダブルクリックによる列幅自動調整
  function autoFitColumn(
    event: MouseEvent,
    columnKey: string
  ): void {
    event.preventDefault();
    event.stopPropagation();

    const handle = event.currentTarget;

    if (!(handle instanceof HTMLElement)) {
      return;
    }

    const header = handle.closest("th");
    const table = handle.closest("table");

    if (!header || !table) return;

    const columnIndex = header.cellIndex;

    const label = header.querySelector(
      ".company-search-column-label"
    );

    let requiredWidth = measureTextWidth(
      label?.textContent?.trim() ?? "",
      header
    );

    // 現在表示されているデータを測定
    for (const body of table.tBodies) {
      for (const row of body.rows) {
        const cell = row.cells[columnIndex];

        if (!cell || cell.colSpan !== 1) {
          continue;
        }

        const cellWidth = measureTextWidth(
          cell.textContent?.trim() ?? "",
          cell
        );

        requiredWidth = Math.max(
          requiredWidth,
          cellWidth
        );
      }
    }

    options.onResize(
      columnKey,
      normalizeWidth(
        Math.ceil(requiredWidth + 12)
      )
    );
  }

  // 画面終了時にイベントを解除
  onBeforeUnmount(() => {
    stopColumnResize();
  });

  return {
    resizingColumnKey,
    startColumnResize,
    stopColumnResize,
    autoFitColumn,
  };
}
