<script setup lang="ts">
import { reactive, watch } from "vue";
import type { DashboardWidget } from "./WidgetTypes";
import "./WidgetSettings.css";

const props = defineProps<{
  widget: DashboardWidget | null;
}>();

const emit = defineEmits<{
  (event: "save", widget: DashboardWidget): void;
  (event: "close"): void;
}>();

const colors = [
  "#3977d5",
  "#258b65",
  "#d97706",
  "#dc4c4c",
  "#8b5cf6",
  "#0891b2",
  "#db2777",
  "#64748b",
];

const form = reactive<DashboardWidget>({
  id: "",
  type: "notice",
  title: "",
  displayMode: "thumbnail",
  x: 0,
  y: 0,
  width: 460,
  height: 280,
  order: 0,
  visible: true,
  pinned: true,
  color: "#3977d5",
});

const errorMessage = reactive({ text: "" });

watch(
  () => props.widget,
  (widget) => {
    errorMessage.text = "";
    if (!widget) return;

    Object.assign(form, {
      ...widget,
      pinned: widget.pinned ?? widget.visible,
      visible: widget.pinned ?? widget.visible,
      color: widget.color || "#3977d5",
    });
  },
  { immediate: true }
);

function save() {
  errorMessage.text = "";

  if (!form.title.trim()) {
    errorMessage.text = "タイトルを入力してください。";
    return;
  }

  if (!Number.isFinite(form.x) || form.x < 0) {
    errorMessage.text = "X位置は0以上の数値にしてください。";
    return;
  }

  if (!Number.isFinite(form.y) || form.y < 0) {
    errorMessage.text = "Y位置は0以上の数値にしてください。";
    return;
  }

  if (!Number.isFinite(form.width) || form.width < 260) {
    errorMessage.text = "幅は260以上にしてください。";
    return;
  }

  if (!Number.isFinite(form.height) || form.height < 160) {
    errorMessage.text = "高さは160以上にしてください。";
    return;
  }

  if (!Number.isFinite(form.order) || form.order < 0) {
    errorMessage.text = "表示順は0以上の数値にしてください。";
    return;
  }

  emit("save", {
    ...form,
    title: form.title.trim(),
    x: Math.round(form.x),
    y: Math.round(form.y),
    width: Math.round(form.width),
    height: Math.round(form.height),
    order: Math.round(form.order),
    visible: form.pinned,
  });
}

function close() {
  emit("close");
}
</script>

<template>
  <div class="widget-settings-overlay" @click.self="close">
    <section
      class="widget-settings-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="widget-settings-title"
    >
      <header class="widget-settings-header">
        <h2 id="widget-settings-title">ウィジェットのプロパティ</h2>
        <button
          type="button"
          class="widget-settings-close"
          aria-label="閉じる"
          @click="close"
        >
          ×
        </button>
      </header>

      <div class="widget-settings-body">
        <div class="widget-settings-field">
          <label for="widget-title">タイトル</label>
          <input
            id="widget-title"
            v-model="form.title"
            type="text"
            maxlength="100"
          />
        </div>

        <div class="widget-settings-field">
          <label for="widget-display-mode">表示形式</label>
          <select id="widget-display-mode" v-model="form.displayMode">
            <option value="thumbnail">ウィンドウ表示</option>
            <option value="button">ボタン表示</option>
          </select>
        </div>

        <div class="widget-settings-section-title">表示色</div>
        <div class="widget-color-palette">
          <button
            v-for="color in colors"
            :key="color"
            type="button"
            class="widget-color-swatch"
            :class="{ selected: form.color === color }"
            :style="{ backgroundColor: color }"
            :aria-label="`色 ${color}`"
            @click="form.color = color"
          />
          <input
            v-model="form.color"
            type="color"
            aria-label="自由に色を選択"
            class="widget-color-custom"
          />
        </div>

        <div class="widget-settings-section-title">表示位置</div>
        <div class="widget-settings-grid">
          <div class="widget-settings-field">
            <label for="widget-x">X位置</label>
            <input id="widget-x" v-model.number="form.x" type="number" min="0" />
          </div>
          <div class="widget-settings-field">
            <label for="widget-y">Y位置</label>
            <input id="widget-y" v-model.number="form.y" type="number" min="0" />
          </div>
        </div>

        <div class="widget-settings-section-title">ウィンドウサイズ</div>
        <div class="widget-settings-grid">
          <div class="widget-settings-field">
            <label for="widget-width">幅（px）</label>
            <input id="widget-width" v-model.number="form.width" type="number" min="260" />
          </div>
          <div class="widget-settings-field">
            <label for="widget-height">高さ（px）</label>
            <input id="widget-height" v-model.number="form.height" type="number" min="160" />
          </div>
        </div>

        <div class="widget-settings-field">
          <label for="widget-order">表示順</label>
          <input id="widget-order" v-model.number="form.order" type="number" min="0" />
        </div>

        <div class="widget-settings-options">
          <label class="widget-settings-checkbox">
            <input v-model="form.pinned" type="checkbox" />
            <span>ピン留めする（表示する）</span>
          </label>
        </div>

        <p v-if="errorMessage.text" class="widget-settings-error">
          {{ errorMessage.text }}
        </p>
      </div>

      <footer class="widget-settings-footer">
        <button type="button" class="widget-settings-cancel" @click="close">
          キャンセル
        </button>
        <button type="button" class="widget-settings-save" @click="save">
          保存
        </button>
      </footer>
    </section>
  </div>
</template>