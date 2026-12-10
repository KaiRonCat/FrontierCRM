<script setup lang="ts">
import {
  computed,
  onMounted,
  onBeforeUnmount,
  reactive,
  ref,
  watch,
} from "vue";

import type { CSSProperties } from "vue";

import {
  Pin,
  Settings,
  Grip,
  ExternalLink,
} from "@lucide/vue";

import type { DashboardWidget } from "./WidgetTypes";

import {
  useWidgetSelection,
} from "./useWidgetSelection";

import "./WidgetBoard.css";
import "./WidgetSelection.css";

const props = defineProps<{
  widgets: DashboardWidget[];
}>();

const emit = defineEmits<{
  (
    event: "update:widgets",
    widgets: DashboardWidget[]
  ): void;

  (
    event: "properties",
    widget: DashboardWidget
  ): void;

  (
    event: "open",
    widget: DashboardWidget
  ): void;
}>();

const boardRef = ref<HTMLElement | null>(null);

const {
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
} = useWidgetSelection(
  boardRef,
  () => props.widgets,
  (widgets) => emit("update:widgets", widgets)
);

type PointerAction = {
  id: string;
  mode: "drag" | "resize";
  startX: number;
  startY: number;
  originalX: number;
  originalY: number;
  originalWidth: number;
  originalHeight: number;

  group: {
    id: string;
    x: number;
    y: number;
  }[];
};

let pointerAction: PointerAction | null = null;

const iframeWarnings =
  reactive<Record<string, boolean>>({});

const iframeTimers:
  Record<string, ReturnType<typeof setTimeout>> = {};

const activeIframeUrls =
  new Map<string, string>();

const sortedWidgets = computed(() =>
  [...props.widgets].sort(
    (a, b) => a.order - b.order
  )
);

const visibleWidgets = computed(() =>
  props.widgets.filter(
    (widget) => widget.pinned
  )
);

const boardHeight = computed(() =>
  Math.max(
    320,
    ...visibleWidgets.value.map(
      (widget) =>
        widget.y +
        (
          widget.displayMode === "button"
            ? 56
            : widget.height
        ) +
        30
    )
  )
);

const boardWidth = computed(() =>
  Math.max(
    320,
    ...visibleWidgets.value.map(
      (widget) =>
        widget.x +
        Math.max(260, widget.width) +
        30
    )
  )
);

function widgetStyle(
  widget: DashboardWidget
): CSSProperties {
  return {
    left: `${widget.x}px`,
    top: `${widget.y}px`,
    width: `${widget.width}px`,
    height: `${widget.height}px`,
    zIndex: widget.pinned ? 2 : 1,
    "--widget-accent":
      widget.color || "#3977d5",
  } as CSSProperties;
}

function buttonStyle(
  widget: DashboardWidget
): CSSProperties {
  return {
    left: `${widget.x}px`,
    top: `${widget.y}px`,
    width: `${Math.max(260, widget.width)}px`,
    height: "56px",
    "--widget-accent":
      widget.color || "#3977d5",
  } as CSSProperties;
}

function updateWidget(
  id: string,
  changes: Partial<DashboardWidget>
): void {
  const updated = props.widgets.map(
    (widget) =>
      widget.id === id
        ? { ...widget, ...changes }
        : { ...widget }
  );

  emit("update:widgets", updated);
}

function startPointerAction(
  event: PointerEvent,
  widget: DashboardWidget,
  mode: "drag" | "resize"
): void {
  if (event.button !== 0) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();

  closeContextMenu();

  if (event.ctrlKey || event.metaKey) {
    selectWidget(widget.id, true);
    return;
  }

  if (!selectedIds.value.has(widget.id)) {
    selectWidget(widget.id);
  }

  stopPointerAction();

  const group =
    mode === "drag"
      ? visibleWidgets.value
          .filter(
            (item) =>
              selectedIds.value.has(item.id)
          )
          .map((item) => ({
            id: item.id,
            x: item.x,
            y: item.y,
          }))
      : [];

  pointerAction = {
    id: widget.id,
    mode,
    startX: event.clientX,
    startY: event.clientY,
    originalX: widget.x,
    originalY: widget.y,
    originalWidth: widget.width,
    originalHeight: widget.height,
    group,
  };

  window.addEventListener(
    "pointermove",
    onPointerMove
  );

  window.addEventListener(
    "pointerup",
    stopPointerAction
  );

  window.addEventListener(
    "pointercancel",
    stopPointerAction
  );
}

function onPointerMove(
  event: PointerEvent
): void {
  if (!pointerAction) {
    return;
  }

  const action = pointerAction;

  const deltaX =
    event.clientX - action.startX;

  const deltaY =
    event.clientY - action.startY;

  if (action.mode === "drag") {
    const group = action.group;

    if (group.length === 0) {
      return;
    }

    const minX = Math.min(
      ...group.map((item) => item.x)
    );

    const minY = Math.min(
      ...group.map((item) => item.y)
    );

    const moveX = Math.max(
      -minX,
      deltaX
    );

    const moveY = Math.max(
      -minY,
      deltaY
    );

    const originals = new Map(
      group.map((item) => [
        item.id,
        item,
      ])
    );

    const updated = props.widgets.map(
      (widget) => {
        const original =
          originals.get(widget.id);

        if (!original) {
          return { ...widget };
        }

        return {
          ...widget,
          x: Math.round(
            original.x + moveX
          ),
          y: Math.round(
            original.y + moveY
          ),
        };
      }
    );

    emit("update:widgets", updated);

    return;
  }

  updateWidget(action.id, {
    width: Math.max(
      260,
      action.originalWidth + deltaX
    ),

    height: Math.max(
      160,
      action.originalHeight + deltaY
    ),
  });
}

function stopPointerAction(): void {
  pointerAction = null;

  window.removeEventListener(
    "pointermove",
    onPointerMove
  );

  window.removeEventListener(
    "pointerup",
    stopPointerAction
  );

  window.removeEventListener(
    "pointercancel",
    stopPointerAction
  );
}

function togglePinned(
  widget: DashboardWidget
): void {
  const nextPinned = !widget.pinned;

  updateWidget(widget.id, {
    pinned: nextPinned,
    visible: nextPinned,
  });
}

function openProperties(
  widget: DashboardWidget
): void {
  closeContextMenu();

  emit("properties", widget);
}

function openWidget(
  widget: DashboardWidget
): void {
  closeContextMenu();

  emit("open", widget);
}

function handleWidgetClick(
  event: MouseEvent,
  widget: DashboardWidget
): void {
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault();
    event.stopPropagation();

    selectWidget(widget.id, true);
  }
}

function handleOpenButton(
  event: MouseEvent,
  widget: DashboardWidget
): void {
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault();
    event.stopPropagation();

    selectWidget(widget.id, true);

    return;
  }

  openWidget(widget);
}

function handleDoubleClick(
  event: MouseEvent,
  widget: DashboardWidget
): void {
  if (event.ctrlKey || event.metaKey) {
    return;
  }

  const target = event.target;

  if (
    target instanceof Element &&
    target.closest(
      "button, input, select, textarea, a, [contenteditable='true']"
    )
  ) {
    return;
  }

  openWidget(widget);
}

function clearIframeTimer(
  id: string
): void {
  if (iframeTimers[id]) {
    clearTimeout(iframeTimers[id]);
    delete iframeTimers[id];
  }
}

function startIframeTimer(
  widget: DashboardWidget
): void {
  clearIframeTimer(widget.id);

  iframeWarnings[widget.id] = false;

  iframeTimers[widget.id] =
    setTimeout(() => {
      delete iframeTimers[widget.id];
      iframeWarnings[widget.id] = true;
    }, 10000);
}

function onIframeLoad(
  widget: DashboardWidget
): void {
  clearIframeTimer(widget.id);
  iframeWarnings[widget.id] = false;
}

function onIframeError(
  widget: DashboardWidget
): void {
  clearIframeTimer(widget.id);
  iframeWarnings[widget.id] = true;
}

watch(
  () =>
    props.widgets
      .filter(
        (widget) =>
          widget.pinned &&
          widget.displayMode === "thumbnail" &&
          widget.type === "iframe" &&
          !!widget.url
      )
      .map(
        (widget) =>
          `${widget.id}\u0000${widget.url}`
      )
      .join("\u0001"),

  () => {
    const activeWidgets =
      props.widgets.filter(
        (widget) =>
          widget.pinned &&
          widget.displayMode === "thumbnail" &&
          widget.type === "iframe" &&
          !!widget.url
      );

    const activeIds = new Set(
      activeWidgets.map(
        (widget) => widget.id
      )
    );

    for (const id of activeIframeUrls.keys()) {
      if (!activeIds.has(id)) {
        clearIframeTimer(id);
        delete iframeWarnings[id];
        activeIframeUrls.delete(id);
      }
    }

    activeWidgets.forEach((widget) => {
      const url = widget.url ?? "";

      if (
        activeIframeUrls.get(widget.id) !== url
      ) {
        activeIframeUrls.set(
          widget.id,
          url
        );

        startIframeTimer(widget);
      }
    });
  },

  {
    immediate: true,
    flush: "post",
  }
);

watch(
  () =>
    visibleWidgets.value.map(
      (widget) => widget.id
    ).join("\u0000"),

  () => {
    const visibleIds = new Set(
      visibleWidgets.value.map(
        (widget) => widget.id
      )
    );

    selectedIds.value = new Set(
      [...selectedIds.value].filter(
        (id) => visibleIds.has(id)
      )
    );

    if (selectedIds.value.size === 0) {
      closeContextMenu();
    }
  }
);

onMounted(() => {
  window.addEventListener(
    "keydown",
    onGlobalKeyDown
  );

  window.addEventListener(
    "pointerdown",
    onGlobalPointerDown
  );

  window.addEventListener(
    "resize",
    closeContextMenu
  );
});

onBeforeUnmount(() => {
  stopPointerAction();
  stopSelection();
  clearSelection();

  window.removeEventListener(
    "keydown",
    onGlobalKeyDown
  );

  window.removeEventListener(
    "pointerdown",
    onGlobalPointerDown
  );

  window.removeEventListener(
    "resize",
    closeContextMenu
  );

  Object.keys(iframeTimers).forEach(
    (id) => {
      clearIframeTimer(id);
    }
  );

  activeIframeUrls.clear();
});
</script>

<template>
  <div
    ref="boardRef"
    class="widget-board"
    :class="{
      'widget-board-selecting': !!selectionRect,
    }"
    :style="{
      minHeight: `${boardHeight}px`,
      minWidth: `${boardWidth}px`,
    }"
    @pointerdown.self="startSelection"
    @contextmenu.self.prevent="
      openContextMenu($event)
    "
  >
    <template
      v-for="widget in sortedWidgets"
      :key="widget.id"
    >

      <!-- ボタン表示 -->

      <div
        v-if="
          widget.pinned &&
          widget.displayMode === 'button'
        "
        class="widget-button-item"
        :class="{
          'widget-selected':
            selectedIds.has(widget.id),
        }"
        :style="buttonStyle(widget)"
        @click="
          handleWidgetClick($event, widget)
        "
        @contextmenu.prevent.stop="
          openContextMenu($event, widget.id)
        "
      >
        <button
          type="button"
          class="widget-button-drag"
          title="移動"
          aria-label="移動"
          @pointerdown="
            startPointerAction(
              $event,
              widget,
              'drag'
            )
          "
          @click.stop
        >
          <Grip aria-hidden="true" />
        </button>

        <button
          type="button"
          class="widget-open-button"
          :title="widget.title"
          @click.stop="
            handleOpenButton($event, widget)
          "
        >
          <span class="widget-open-button-title">
            {{ widget.title }}
          </span>

          <ExternalLink
            v-if="widget.type === 'iframe'"
            :size="14"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          class="widget-button-pin"
          title="ピン留め解除"
          aria-label="ピン留め解除"
          @click.stop="togglePinned(widget)"
        >
          <Pin aria-hidden="true" />
        </button>

        <button
          type="button"
          class="widget-button-settings"
          title="プロパティ"
          aria-label="プロパティ"
          @click.stop="openProperties(widget)"
        >
          <Settings aria-hidden="true" />
        </button>
      </div>

      <!-- サムネイル表示 -->

      <section
        v-else-if="widget.pinned"
        class="widget-window"
        :class="{
          'widget-window-pinned':
            widget.pinned,

          'widget-window-iframe':
            widget.type === 'iframe',

          'widget-window-notice':
            widget.type === 'notice',

          'widget-window-company-search':
            widget.type === 'company-search',

          'widget-selected':
            selectedIds.has(widget.id),
        }"
        :style="widgetStyle(widget)"
        @click="
          handleWidgetClick($event, widget)
        "
        @contextmenu="
          openContextMenu($event, widget.id)
        "
      >

        <!-- タイトルバー -->

        <header
          class="widget-header"
          @pointerdown="
            startPointerAction(
              $event,
              widget,
              'drag'
            )
          "
          @click.stop
        >
          <span
            class="widget-title"
            :title="widget.title"
          >
            {{ widget.title }}
          </span>

          <div
            class="widget-header-actions"
            @pointerdown.stop
            @click.stop
          >
            <slot
              :name="`${widget.id}-title-actions`"
              :widget="widget"
            />

            <button
              type="button"
              class="widget-action-button"
              :title="
                widget.type === 'iframe'
                  ? '別タブで開く'
                  : '画面を開く'
              "
              :aria-label="
                widget.type === 'iframe'
                  ? '別タブで開く'
                  : '画面を開く'
              "
              @click="openWidget(widget)"
            >
              <ExternalLink aria-hidden="true" />
            </button>

            <button
              type="button"
              class="widget-action-button widget-pin-button is-active"
              title="ピン留め解除（非表示）"
              aria-label="ピン留め解除（非表示）"
              @click="togglePinned(widget)"
            >
              <Pin aria-hidden="true" />
            </button>

            <button
              type="button"
              class="widget-action-button"
              title="プロパティ"
              aria-label="プロパティ"
              @click="openProperties(widget)"
            >
              <Settings aria-hidden="true" />
            </button>
          </div>
        </header>

        <!-- ウィジェット表示内容 -->

        <div
          class="widget-window-content"
          @dblclick="
            handleDoubleClick(
              $event,
              widget
            )
          "
        >
          <template v-if="widget.type === 'iframe'">
            <iframe
              v-if="widget.url"
              :key="`${widget.id}-${widget.url}`"
              class="widget-iframe"
              :src="widget.url"
              :title="widget.title"
              tabindex="-1"
              @load="onIframeLoad(widget)"
              @error="onIframeError(widget)"
            />

            <div
              v-if="widget.url"
              class="widget-iframe-overlay"
              title="ダブルクリックで別タブに開く"
            />

            <div
              v-else
              class="widget-empty-message"
            >
              URLが設定されていません。
            </div>

            <div
              v-if="iframeWarnings[widget.id]"
              class="widget-iframe-warning"
            >
              <p>
                ページの読み込み状態を確認できません。
              </p>

              <p>
                サイト側の設定により、この画面内に表示できない場合があります。
              </p>

              <button
                v-if="widget.url"
                type="button"
                class="widget-iframe-open-button"
                @click="openWidget(widget)"
              >
                別タブで開く
              </button>
            </div>
          </template>

          <slot
            v-else
            :name="widget.id"
            :widget="widget"
          >
            <div class="widget-empty-message">
              表示する内容がありません。
            </div>
          </slot>
        </div>

        <!-- サイズ変更 -->

        <div
          class="widget-resize-handle"
          title="サイズ変更"
          @pointerdown="
            startPointerAction(
              $event,
              widget,
              'resize'
            )
          "
          @click.stop
        >
          <Grip
            :size="16"
            aria-hidden="true"
          />
        </div>
      </section>
    </template>

    <!-- 複数選択範囲 -->

    <div
      v-if="selectionRect"
      class="widget-selection-rectangle"
      :style="{
        left: `${selectionRect.x}px`,
        top: `${selectionRect.y}px`,
        width: `${selectionRect.width}px`,
        height: `${selectionRect.height}px`,
      }"
    />

    <!-- 右クリックメニュー -->

    <Teleport to="body">
      <div
        v-if="contextMenu"
        class="widget-context-menu"
        :style="{
          left: `${contextMenu.x}px`,
          top: `${contextMenu.y}px`,
        }"
        role="menu"
        @pointerdown.stop
        @contextmenu.prevent
      >
        <div class="widget-context-menu-heading">
          {{ selectedCount }} 個のウィジェットを選択中
        </div>

        <template
          v-for="item in menuItems"
          :key="item.id"
        >
          <div
            v-if="item.separator"
            class="widget-context-menu-divider"
          />

          <button
            type="button"
            role="menuitem"
            :disabled="
              selectedCount < item.minCount
            "
            @click="
              executeMenuAction(item.id)
            "
          >
            <span
              class="widget-context-menu-icon"
              aria-hidden="true"
            >
              {{ item.icon }}
            </span>

            <span>{{ item.label }}</span>
          </button>
        </template>
      </div>
    </Teleport>
  </div>
</template>
