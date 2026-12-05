<script setup lang="ts">
import { reactive, watch } from "vue";
import type { DashboardWidget } from "./WidgetTypes";
import "./IframeSettings.css";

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
  type: "iframe",
  title: "",
  displayMode: "thumbnail",
  x: 0,
  y: 0,
  width: 600,
  height: 400,
  order: 0,
  visible: true,
  pinned: true,
  color: "#3977d5",
  url: "",
});

const errorMessage = reactive({ text: "" });

watch(
  () => props.widget,
  (widget) => {
    errorMessage.text = "";

    if (widget) {
      Object.assign(form, {
        ...widget,
        type: "iframe",
        url: widget.url ?? "",
        pinned: widget.pinned ?? widget.visible,
        visible: widget.pinned ?? widget.visible,
        color: widget.color || "#3977d5",
      });
      return;
    }

    Object.assign(form, {
      id: "",
      type: "iframe",
      title: "",
      displayMode: "thumbnail",
      x: 0,
      y: 0,
      width: 600,
      height: 400,
      order: 0,
      visible: true,
      pinned: true,
      color: "#3977d5",
      url: "",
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

if (!(form.url ?? "").trim()) {
  errorMessage.text = "URLを入力してください。";
  return;
}

let parsedUrl: URL;

try {
  parsedUrl = new URL((form.url ?? "").trim());
} catch {
  errorMessage.text = "正しいURLを入力してください。";
  return;
}

  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    errorMessage.text = "URLは http または https で入力してください。";
    return;
  }

  if (!Number.isFinite(form.x) || form.x < 0) {
    errorMessage.text = "X位置は0以上にしてください。";
    return;
  }

  if (!Number.isFinite(form.y) || form.y < 0) {
    errorMessage.text = "Y位置は0以上にしてください。";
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

  emit("save", {
    ...form,
    type: "iframe",
    title: form.title.trim(),
    url: parsedUrl.toString(),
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
  <div class="iframe-settings-overlay" @click.self="close">
    <section
      class="iframe-settings-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="iframe-settings-title"
    >
      <header class="iframe-settings-header">
        <h2 id="iframe-settings-title">iframeウィジェットの設定</h2>
        <button
          type="button"
          class="iframe-settings-close"
          aria-label="閉じる"
          @click="close"
        >
          ×
        </button>
      </header>

      <div class="iframe-settings-body">
        <div class="iframe-settings-field">
          <label for="iframe-title">タイトル</label>
          <input
            id="iframe-title"
            v-model="form.title"
            type="text"
            maxlength="100"
            placeholder="例：Google"
          />
        </div>

        <div class="iframe-settings-field">
          <label for="iframe-url">表示するURL</label>
          <input
            id="iframe-url"
            v-model="form.url"
            type="url"
            placeholder="https://example.com/"
          />
          <p class="iframe-settings-help">
            http または https で始まるURLを入力してください。
          </p>
        </div>

        <div class="iframe-settings-field">
          <label for="iframe-display-mode">表示形式</label>
          <select id="iframe-display-mode" v-model="form.displayMode">
            <option value="thumbnail">ウィンドウ表示</option>
            <option value="button">ボタン表示</option>
          </select>
          <p class="iframe-settings-help">
            ボタン表示の場合は、クリックすると別タブで開きます。
          </p>
        </div>

        <div class="iframe-settings-section-title">表示色</div>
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

        <div class="iframe-settings-section-title">表示位置</div>
        <div class="iframe-settings-grid">
          <div class="iframe-settings-field">
            <label for="iframe-x">X位置</label>
            <input id="iframe-x" v-model.number="form.x" type="number" min="0" />
          </div>
          <div class="iframe-settings-field">
            <label for="iframe-y">Y位置</label>
            <input id="iframe-y" v-model.number="form.y" type="number" min="0" />
          </div>
        </div>

        <div class="iframe-settings-section-title">ウィンドウサイズ</div>
        <div class="iframe-settings-grid">
          <div class="iframe-settings-field">
            <label for="iframe-width">幅（px）</label>
            <input id="iframe-width" v-model.number="form.width" type="number" min="260" />
          </div>
          <div class="iframe-settings-field">
            <label for="iframe-height">高さ（px）</label>
            <input id="iframe-height" v-model.number="form.height" type="number" min="160" />
          </div>
        </div>

        <div class="iframe-settings-field">
          <label for="iframe-order">表示順</label>
          <input id="iframe-order" v-model.number="form.order" type="number" min="0" />
        </div>

        <div class="iframe-settings-options">
          <label class="iframe-settings-checkbox">
            <input v-model="form.pinned" type="checkbox" />
            <span>ピン留めする（表示する）</span>
          </label>
        </div>

        <p v-if="errorMessage.text" class="iframe-settings-error">
          {{ errorMessage.text }}
        </p>
      </div>

      <footer class="iframe-settings-footer">
        <button type="button" class="iframe-settings-cancel" @click="close">
          キャンセル
        </button>
        <button type="button" class="iframe-settings-save" @click="save">
          保存
        </button>
      </footer>
    </section>
  </div>
</template>