import {
  computed,
  ref,
} from "vue";

import type { Ref } from "vue";

import type {
  DashboardWidget,
} from "./WidgetTypes";

type Point = {
  x: number;
  y: number;
};

type SelectionRectangle = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type SelectionAction = {
  start: Point;
  originalIds: Set<string>;
  additive: boolean;
  pointerId: number;
};

type MenuAction =
  | "left"
  | "right"
  | "top"
  | "bottom"
  | "center-horizontal"
  | "center-vertical"
  | "distribute-horizontal"
  | "distribute-vertical"
  | "same-width"
  | "same-height"
  | "clear";

type MenuItem = {
  id: MenuAction;
  label: string;
  icon: string;
  minCount: number;
  separator?: boolean;
};

const menuItems: MenuItem[] = [
  {
    id: "left",
    label: "左揃え",
    icon: "⇤",
    minCount: 2,
  },
  {
    id: "right",
    label: "右揃え",
    icon: "⇥",
    minCount: 2,
  },
  {
    id: "top",
    label: "上揃え",
    icon: "↥",
    minCount: 2,
  },
  {
    id: "bottom",
    label: "下揃え",
    icon: "↧",
    minCount: 2,
  },
  {
    id: "center-horizontal",
    label: "左右中央揃え",
    icon: "↔",
    minCount: 2,
  },
  {
    id: "center-vertical",
    label: "上下中央揃え",
    icon: "↕",
    minCount: 2,
  },
  {
    id: "distribute-horizontal",
    label: "横方向に均等配置",
    icon: "⇔",
    minCount: 3,
    separator: true,
  },
  {
    id: "distribute-vertical",
    label: "縦方向に均等配置",
    icon: "⇕",
    minCount: 3,
  },
  {
    id: "same-width",
    label: "幅を揃える",
    icon: "↔",
    minCount: 2,
    separator: true,
  },
  {
    id: "same-height",
    label: "高さを揃える",
    icon: "↕",
    minCount: 2,
  },
  {
    id: "clear",
    label: "選択解除",
    icon: "×",
    minCount: 1,
    separator: true,
  },
];

function getWidth(
  widget: DashboardWidget
): number {
  return Math.max(
    260,
    widget.width
  );
}

function getHeight(
  widget: DashboardWidget
): number {
  return widget.displayMode === "button"
    ? 56
    : Math.max(160, widget.height);
}

function isEditableTarget(
  target: EventTarget | null
): boolean {
  return (
    target instanceof Element &&
    !!target.closest(
      "input, textarea, select, [contenteditable='true']"
    )
  );
}

export function useWidgetSelection(
  boardRef: Ref<HTMLElement | null>,
  getWidgets: () => DashboardWidget[],
  updateWidgets: (
    widgets: DashboardWidget[]
  ) => void
) {
  const selectedIds =
    ref<Set<string>>(new Set());

  const selectionRect =
    ref<SelectionRectangle | null>(null);

  const contextMenu =
    ref<Point | null>(null);

  let selectionAction:
    SelectionAction | null = null;

  let referenceId: string | null = null;

  const selectedWidgets = computed(() =>
    getWidgets().filter(
      (widget) =>
        widget.pinned &&
        selectedIds.value.has(widget.id)
    )
  );

  const selectedCount = computed(
    () => selectedWidgets.value.length
  );

  function getBoardPoint(
    event: PointerEvent
  ): Point {
    const rect =
      boardRef.value?.getBoundingClientRect();

    return {
      x: Math.max(
        0,
        event.clientX - (rect?.left ?? 0)
      ),

      y: Math.max(
        0,
        event.clientY - (rect?.top ?? 0)
      ),
    };
  }

  function closeContextMenu(): void {
    contextMenu.value = null;
  }

  function clearSelection(): void {
    selectedIds.value = new Set();
    referenceId = null;

    closeContextMenu();
  }

  function selectWidget(
    id: string,
    additive = false
  ): void {
    const next = additive
      ? new Set(selectedIds.value)
      : new Set<string>();

    if (additive && next.has(id)) {
      next.delete(id);

      if (referenceId === id) {
        referenceId =
          [...next][0] ?? null;
      }
    } else {
      next.add(id);

      if (
        !referenceId ||
        !additive ||
        !next.has(referenceId)
      ) {
        referenceId = id;
      }
    }

    selectedIds.value = next;
  }

  function startSelection(
    event: PointerEvent
  ): void {
    if (
      event.button !== 0 ||
      event.pointerType === "touch"
    ) {
      return;
    }

    event.preventDefault();

    closeContextMenu();
    stopSelection();

    const additive =
      event.ctrlKey || event.metaKey;

    const originalIds =
      new Set(selectedIds.value);

    if (!additive) {
      clearSelection();
    }

    const point = getBoardPoint(event);

    selectionAction = {
      start: point,
      originalIds,
      additive,
      pointerId: event.pointerId,
    };

    selectionRect.value = {
      x: point.x,
      y: point.y,
      width: 0,
      height: 0,
    };

    window.addEventListener(
      "pointermove",
      moveSelection
    );

    window.addEventListener(
      "pointerup",
      finishSelection
    );

    window.addEventListener(
      "pointercancel",
      cancelSelection
    );
  }

  function moveSelection(
    event: PointerEvent
  ): void {
    if (
      !selectionAction ||
      event.pointerId !==
        selectionAction.pointerId
    ) {
      return;
    }

    const point = getBoardPoint(event);

    const start =
      selectionAction.start;

    const left = Math.min(
      start.x,
      point.x
    );

    const top = Math.min(
      start.y,
      point.y
    );

    const right = Math.max(
      start.x,
      point.x
    );

    const bottom = Math.max(
      start.y,
      point.y
    );

    selectionRect.value = {
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    };

    const next =
      selectionAction.additive
        ? new Set(
            selectionAction.originalIds
          )
        : new Set<string>();

    if (
      right - left >= 4 ||
      bottom - top >= 4
    ) {
      for (const widget of getWidgets()) {
        if (!widget.pinned) {
          continue;
        }

        const widgetRight =
          widget.x + getWidth(widget);

        const widgetBottom =
          widget.y + getHeight(widget);

        const intersects =
          widget.x < right &&
          widgetRight > left &&
          widget.y < bottom &&
          widgetBottom > top;

        if (intersects) {
          next.add(widget.id);
        }
      }
    }

    selectedIds.value = next;

    if (
      !referenceId ||
      !next.has(referenceId)
    ) {
      referenceId =
        [...next][0] ?? null;
    }
  }

  function finishSelection(
    event: PointerEvent
  ): void {
    if (
      !selectionAction ||
      event.pointerId !==
        selectionAction.pointerId
    ) {
      return;
    }

    moveSelection(event);
    stopSelection();
  }

  function cancelSelection(
    event: PointerEvent
  ): void {
    if (
      !selectionAction ||
      event.pointerId !==
        selectionAction.pointerId
    ) {
      return;
    }

    selectedIds.value = new Set(
      selectionAction.originalIds
    );

    referenceId =
      [...selectedIds.value][0] ?? null;

    stopSelection();
  }

  function stopSelection(): void {
    selectionAction = null;
    selectionRect.value = null;

    window.removeEventListener(
      "pointermove",
      moveSelection
    );

    window.removeEventListener(
      "pointerup",
      finishSelection
    );

    window.removeEventListener(
      "pointercancel",
      cancelSelection
    );
  }

  function openContextMenu(
    event: MouseEvent,
    widgetId?: string
  ): void {
    // メモ入力欄などでは
    // ブラウザ標準の右クリックを維持する。

    if (isEditableTarget(event.target)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (
      widgetId &&
      !selectedIds.value.has(widgetId)
    ) {
      selectWidget(widgetId);
    }

    if (widgetId) {
      referenceId = widgetId;
    }

    if (selectedCount.value === 0) {
      closeContextMenu();
      return;
    }

    const menuWidth = 248;
    const menuHeight = 420;

    contextMenu.value = {
      x: Math.max(
        8,
        Math.min(
          event.clientX,
          window.innerWidth -
            menuWidth -
            8
        )
      ),

      y: Math.max(
        8,
        Math.min(
          event.clientY,
          window.innerHeight -
            menuHeight -
            8
        )
      ),
    };
  }

  function executeMenuAction(
    action: MenuAction
  ): void {
    if (action === "clear") {
      clearSelection();
      return;
    }

    const widgets =
      selectedWidgets.value;

    const menuItem =
      menuItems.find(
        (item) => item.id === action
      );

    if (
      !menuItem ||
      widgets.length < menuItem.minCount
    ) {
      return;
    }

    const reference =
      widgets.find(
        (widget) =>
          widget.id === referenceId
      ) ?? widgets[0];

    if (!reference) {
      return;
    }

    const left = Math.min(
      ...widgets.map(
        (widget) => widget.x
      )
    );

    const top = Math.min(
      ...widgets.map(
        (widget) => widget.y
      )
    );

    const right = Math.max(
      ...widgets.map(
        (widget) =>
          widget.x + getWidth(widget)
      )
    );

    const bottom = Math.max(
      ...widgets.map(
        (widget) =>
          widget.y + getHeight(widget)
      )
    );

    const centerX =
      (left + right) / 2;

    const centerY =
      (top + bottom) / 2;

    const changes =
      new Map<
        string,
        Partial<DashboardWidget>
      >();

    if (
      action === "distribute-horizontal"
    ) {
      const sorted = [...widgets].sort(
        (a, b) => a.x - b.x
      );

      const totalWidth =
        sorted.reduce(
          (sum, widget) =>
            sum + getWidth(widget),
          0
        );

      const gap = Math.max(
        0,
        (
          right -
          left -
          totalWidth
        ) /
          (sorted.length - 1)
      );

      let position = left;

      for (const widget of sorted) {
        changes.set(widget.id, {
          x: Math.round(position),
        });

        position +=
          getWidth(widget) + gap;
      }
    } else if (
      action === "distribute-vertical"
    ) {
      const sorted = [...widgets].sort(
        (a, b) => a.y - b.y
      );

      const totalHeight =
        sorted.reduce(
          (sum, widget) =>
            sum + getHeight(widget),
          0
        );

      const gap = Math.max(
        0,
        (
          bottom -
          top -
          totalHeight
        ) /
          (sorted.length - 1)
      );

      let position = top;

      for (const widget of sorted) {
        changes.set(widget.id, {
          y: Math.round(position),
        });

        position +=
          getHeight(widget) + gap;
      }
    } else {
      const thumbnailReference =
        reference.displayMode === "thumbnail"
          ? reference
          : widgets.find(
              (widget) =>
                widget.displayMode === "thumbnail"
            );

      for (const widget of widgets) {
        const change:
          Partial<DashboardWidget> = {};

        switch (action) {
          case "left":
            change.x = left;
            break;

          case "right":
            change.x =
              right - getWidth(widget);
            break;

          case "top":
            change.y = top;
            break;

          case "bottom":
            change.y =
              bottom - getHeight(widget);
            break;

          case "center-horizontal":
            change.x = Math.max(
              0,
              Math.round(
                centerX -
                getWidth(widget) / 2
              )
            );
            break;

          case "center-vertical":
            change.y = Math.max(
              0,
              Math.round(
                centerY -
                getHeight(widget) / 2
              )
            );
            break;

          case "same-width":
            change.width =
              getWidth(reference);
            break;

          case "same-height":
            if (
              widget.displayMode === "button"
            ) {
              change.height = 56;
            } else if (
              thumbnailReference
            ) {
              change.height =
                getHeight(
                  thumbnailReference
                );
            }
            break;
        }

        changes.set(
          widget.id,
          change
        );
      }
    }

    const updated =
      getWidgets().map(
        (widget) => {
          const change =
            changes.get(widget.id);

          return change
            ? {
                ...widget,
                ...change,
              }
            : { ...widget };
        }
      );

    updateWidgets(updated);

    closeContextMenu();
  }

  function onGlobalKeyDown(
    event: KeyboardEvent
  ): void {
    if (
      isEditableTarget(event.target)
    ) {
      return;
    }

    if (event.key === "Escape") {
      stopSelection();
      clearSelection();
    }
  }

  function onGlobalPointerDown(
    event: PointerEvent
  ): void {
    const target = event.target;

    if (!(target instanceof Element)) {
      return;
    }

    if (
      target.closest(
        ".widget-context-menu"
      )
    ) {
      return;
    }

    closeContextMenu();
  }

  return {
    selectedIds,
    selectionRect,
    contextMenu,
    selectedCount,
    menuItems,
    startSelection,
    selectWidget,
    clearSelection,
    closeContextMenu,
    openContextMenu,
    executeMenuAction,
    onGlobalKeyDown,
    onGlobalPointerDown,
    stopSelection,
  };
}
