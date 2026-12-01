<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, watch } from "vue";
import type { CSSProperties } from "vue";
import type { DashboardWidget } from "./WidgetTypes";
import "./WidgetBoard.css";

const props = defineProps<{
  widgets: DashboardWidget[];
}>();

const emit = defineEmits<{
  (event: "update:widgets", widgets: DashboardWidget[]): void;
  (event: "properties", widget: DashboardWidget): void;
  (event: "open", widget: DashboardWidget): void;
}>();

type PointerAction = {
  id: string;
  mode: "drag" | "resize";
  startX: number;
  startY: number;
  originalX: number;
  originalY: number;
  originalWidth: number;
  originalHeight: number;
};

let pointerAction: PointerAction | null = null;

const iframeWarnings = reactive<Record<string, boolean>>({});
const iframeTimers: Record<string, ReturnType<typeof setTimeout>> = {};

const sortedWidgets = computed(() =>
  [...props.widgets].sort((a, b) => a.order - b.order)
);

const boardHeight = computed(() => {
  const visibleWidgets = props.widgets.filter(
    (widget) => widget.pinned && widget.displayMode === "thumbnail"
  );

  if (visibleWidgets.length === 0) return 320;

  return Math.max(
    320,
    ...visibleWidgets.map((widget) => widget.y + widget.height + 30)
  );
});

function widgetStyle(widget: DashboardWidget): CSSProperties {
  return {
    left: `${widget.x}px`,
    top: `${widget.y}px`,
    width: `${widget.width}px`,
    height: `${widget.height}px`,
    zIndex: widget.pinned ? 2 : 1,
    "--widget-accent": widget.color || "#3977d5",
  } as CSSProperties;
}

function buttonStyle(widget: DashboardWidget): CSSProperties {
  return {
    left: `${widget.x}px`,
    top: `${widget.y}px`,
    "--widget-accent": widget.color || "#3977d5",
  } as CSSProperties;
}

function updateWidget(id: string, changes: Partial<DashboardWidget>) {
  const updated = props.widgets.map((widget) =>
    widget.id === id ? { ...widget, ...changes } : { ...widget }
  );

  emit("update:widgets", updated);
}

function startPointerAction(
  event: PointerEvent,
  widget: DashboardWidget,
  mode: "drag" | "resize"
) {
  if (event.button !== 0) return;

  event.preventDefault();
  event.stopPropagation();

  pointerAction = {
    id: widget.id,
    mode,
    startX: event.clientX,
    startY: event.clientY,
    originalX: widget.x,
    originalY: widget.y,
    originalWidth: widget.width,
    originalHeight: widget.height,
  };

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", stopPointerAction);
  window.addEventListener("pointercancel", stopPointerAction);
}

function onPointerMove(event: PointerEvent) {
  if (!pointerAction) return;

  const action = pointerAction;
  const deltaX = event.clientX - action.startX;
  const deltaY = event.clientY - action.startY;

  if (action.mode === "drag") {
    updateWidget(action.id, {
      x: Math.max(0, action.originalX + deltaX),
      y: Math.max(0, action.originalY + deltaY),
    });
    return;
  }

  updateWidget(action.id, {
    width: Math.max(260, action.originalWidth + deltaX),
    height: Math.max(160, action.originalHeight + deltaY),
  });
}

function stopPointerAction() {
  pointerAction = null;

  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", stopPointerAction);
  window.removeEventListener("pointercancel", stopPointerAction);
}

function togglePinned(widget: DashboardWidget) {
  const nextPinned = !widget.pinned;

  updateWidget(widget.id, {
    pinned: nextPinned,
    visible: nextPinned,
  });
}

function openProperties(widget: DashboardWidget) {
  emit("properties", widget);
}

function openWidget(widget: DashboardWidget) {
  emit("open", widget);
}

function clearIframeTimer(id: string) {
  if (iframeTimers[id]) {
    clearTimeout(iframeTimers[id]);
    delete iframeTimers[id];
  }
}

function startIframeTimer(widget: DashboardWidget) {
  clearIframeTimer(widget.id);
  iframeWarnings[widget.id] = false;

  iframeTimers[widget.id] = setTimeout(() => {
    delete iframeTimers[widget.id];
    iframeWarnings[widget.id] = true;
  }, 10000);
}

function onIframeLoad(widget: DashboardWidget) {
  clearIframeTimer(widget.id);
  iframeWarnings[widget.id] = false;
}

function onIframeError(widget: DashboardWidget) {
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
      .map((widget) => `${widget.id}\u0000${widget.url}`)
      .join("\u0001"),
  () => {
    const activeWidgets = props.widgets.filter(
      (widget) =>
        widget.pinned &&
        widget.displayMode === "thumbnail" &&
        widget.type === "iframe" &&
        !!widget.url
    );

    const activeIds = new Set(activeWidgets.map((widget) => widget.id));

    Object.keys(iframeTimers).forEach((id) => {
      if (!activeIds.has(id)) {
        clearIframeTimer(id);
        iframeWarnings[id] = false;
      }
    });

    activeWidgets.forEach((widget) => {
      if (!iframeTimers[widget.id]) {
        startIframeTimer(widget);
      }
    });
  },
  { immediate: true, flush: "post" }
);

onBeforeUnmount(() => {
  stopPointerAction();

  Object.keys(iframeTimers).forEach((id) => {
    clearIframeTimer(id);
  });
});
</script>

<template>
  <div
    class="widget-board"
    :style="{ minHeight: `${boardHeight}px` }"
  >
    <template v-for="widget in sortedWidgets" :key="widget.id">
      <!-- ボタン表示 -->
      <div
        v-if="widget.pinned && widget.displayMode === 'button'"
        class="widget-button-item"
        :style="buttonStyle(widget)"
      >
        <button
          type="button"
          class="widget-open-button"
          @click="openWidget(widget)"
        >
          <span class="widget-open-button-title">
            {{ widget.title }}
          </span>
        </button>

        <button
          type="button"
          class="widget-button-pin"
          title="ピン留め解除"
          aria-label="ピン留め解除"
          @click="togglePinned(widget)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m16 3 5 5-4 1-3 4-1 5-2-2-4 4-1-1 4-4-2-2 5-1 4-3 1-4Z" />
            <path d="m8 16-4 4" />
          </svg>
        </button>

        <button
          type="button"
          class="widget-button-settings"
          title="プロパティ"
          aria-label="プロパティ"
          @click="openProperties(widget)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 2.94-.09-.03a1.7 1.7 0 0 0-1.83.5l-.06.07h-3.4l-.02-.1a1.7 1.7 0 0 0-1.2-1.38 1.7 1.7 0 0 0-1.8.52l-.07.07-2.94-1.7.03-.09a1.7 1.7 0 0 0-.5-1.83l-.07-.06v-3.4l.1-.02a1.7 1.7 0 0 0 1.38-1.2 1.7 1.7 0 0 0-.52-1.8l-.07-.07 1.7-2.94.09.03a1.7 1.7 0 0 0 1.83-.5l.06-.07h3.4l.02.1a1.7 1.7 0 0 0 1.2 1.38 1.7 1.7 0 0 0 1.8-.52l.07-.07 2.94 1.7-.03.09a1.7 1.7 0 0 0 .5 1.83l.07.06v3.4l-.1.02a1.7 1.7 0 0 0-1.38 1.2Z" />
          </svg>
        </button>
      </div>

      <!-- サムネイル表示 -->
      <section
        v-else-if="widget.pinned"
        class="widget-window"
        :class="{
          'widget-window-pinned': widget.pinned,
          'widget-window-iframe': widget.type === 'iframe',
        }"
        :style="widgetStyle(widget)"
      >
        <header
          class="widget-header"
          @pointerdown="startPointerAction($event, widget, 'drag')"
        >
          <span class="widget-title" :title="widget.title">
            {{ widget.title }}
          </span>

          <div class="widget-header-actions" @pointerdown.stop>
            <slot
              :name="`${widget.id}-title-actions`"
              :widget="widget"
            />

            <button
              type="button"
              class="widget-action-button widget-pin-button is-active"
              title="ピン留め解除（非表示）"
              aria-label="ピン留め解除（非表示）"
              @click="togglePinned(widget)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m16 3 5 5-4 1-3 4-1 5-2-2-4 4-1-1 4-4-2-2 5-1 4-3 1-4Z" />
                <path d="m8 16-4 4" />
              </svg>
            </button>

            <button
              type="button"
              class="widget-action-button"
              title="プロパティ"
              aria-label="プロパティ"
              @click="openProperties(widget)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 2.94-.09-.03a1.7 1.7 0 0 0-1.83.5l-.06.07h-3.4l-.02-.1a1.7 1.7 0 0 0-1.2-1.38 1.7 1.7 0 0 0-1.8.52l-.07.07-2.94-1.7.03-.09a1.7 1.7 0 0 0-.5-1.83l-.07-.06v-3.4l.1-.02a1.7 1.7 0 0 0 1.38-1.2 1.7 1.7 0 0 0-.52-1.8l-.07-.07 1.7-2.94.09.03a1.7 1.7 0 0 0 1.83-.5l.06-.07h3.4l.02.1a1.7 1.7 0 0 0 1.2 1.38 1.7 1.7 0 0 0 1.8-.52l.07-.07 2.94 1.7-.03.09a1.7 1.7 0 0 0 .5 1.83l.07.06v3.4l-.1.02a1.7 1.7 0 0 0-1.38 1.2Z" />
              </svg>
            </button>
          </div>
        </header>

        <div class="widget-window-content">
          <template v-if="widget.type === 'iframe'">
            <iframe
              v-if="widget.url"
              :key="`${widget.id}-${widget.url}`"
              class="widget-iframe"
              :src="widget.url"
              :title="widget.title"
              @load="onIframeLoad(widget)"
              @error="onIframeError(widget)"
            />

            <div v-else class="widget-empty-message">
              URLが設定されていません。
            </div>

            <div
              v-if="iframeWarnings[widget.id]"
              class="widget-iframe-warning"
            >
              <p>ページの読み込み状態を確認できません。</p>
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

        <div
          class="widget-resize-handle"
          title="サイズ変更"
          @pointerdown="startPointerAction($event, widget, 'resize')"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M14 2 2 14M14 7 7 14M14 12l-2 2" />
          </svg>
        </div>
      </section>
    </template>
  </div>
</template>