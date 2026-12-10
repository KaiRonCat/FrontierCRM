<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { X } from "@lucide/vue";

import type { DashboardWidget } from "./WidgetTypes";

import "./WidgetSettings.css";

const props = defineProps<{
  widget: DashboardWidget | null;
}>();

const emit = defineEmits<{
  (event: "save", widget: DashboardWidget): void;
  (event: "delete", id: string): void;
  (event: "close"): void;
}>();

const isNew = !props.widget;

const form = reactive<DashboardWidget>({
  ...(props.widget ?? {
    id: "",
    type: "iframe",
    title: "",
    url: "",
    displayMode: "thumbnail",
    x: 0,
    y: 0,
    width: 460,
    height: 320,
    order: 0,
    pinned: true,
    visible: true,
    color: "#3977d5",
  }),
});

const errorMessage = ref("");

const isIframe = computed(
  () => form.type === "iframe"
);

const canDelete = computed(
  () => !isNew && isIframe.value && !!form.id
);

const restrictedIframe = computed(() => {
  if (!isIframe.value || !form.url) {
    return false;
  }

  try {
    const url = new URL(form.url);

    return (
      url.hostname === "www.nextmvtt.mlit.go.jp" ||
      url.hostname === "www.kei-nextmvtt.jp"
    );
  } catch {
    return false;
  }
});

const colors = [
  "#3977d5",
  "#2563eb",
  "#258b65",
  "#0891b2",
  "#d97706",
  "#dc2626",
  "#8b5cf6",
  "#64748b",
  "#334155",
  "#111827",
];

const effectiveDisplayMode = computed({
  get: () =>
    restrictedIframe.value
      ? "button"
      : form.displayMode,

  set: (value: "button" | "thumbnail") => {
    form.displayMode = value;

    if (value === "thumbnail") {
      form.width = 460;
      form.height = 320;
    } else {
      form.height = 56;
    }
  },
});

function close() {
  emit("close");
}

function deleteWidget() {
  if (!canDelete.value) {
    return;
  }

  const confirmed = window.confirm(
    `「${props.widget?.title ?? form.title}」を削除しますか？\n` +
    "ダッシュボードとメニューから削除されます。"
  );

  if (!confirmed) {
    return;
  }

  emit("delete", form.id);
}

function save() {
  errorMessage.value = "";

  const title = form.title.trim();

  if (!title) {
    errorMessage.value =
      "タイトルを入力してください。";

    return;
  }

  if (isIframe.value) {
    try {
      const url = new URL(
        (form.url ?? "").trim()
      );

      if (
        url.protocol !== "https:" &&
        url.protocol !== "http:"
      ) {
        throw new Error("Invalid URL");
      }

      form.url = url.href;
    } catch {
      errorMessage.value =
        "正しいURLを入力してください。";

      return;
    }
  }

  const values = [
    form.x,
    form.y,
    form.width,
    form.height,
    form.order,
  ];

  if (
    values.some(
      (value) => !Number.isFinite(value)
    )
  ) {
    errorMessage.value =
      "位置・サイズ・表示順を確認してください。";

    return;
  }

  const displayMode =
    effectiveDisplayMode.value;

  const result: DashboardWidget = {
    ...form,

    title,
    displayMode,

    x: Math.max(0, Math.round(form.x)),
    y: Math.max(0, Math.round(form.y)),

    width: Math.max(
      260,
      Math.round(form.width)
    ),

    height:
      displayMode === "button"
        ? 56
        : Math.max(
            160,
            Math.round(form.height)
          ),

    order: Math.max(
      0,
      Math.round(form.order)
    ),

    visible: form.pinned,
  };

  emit("save", result);
}
</script>

<template>
  <Teleport to="body">
    <div
      class="widget-settings-backdrop"
      @click.self="close"
      @keydown.esc="close"
    >
      <section
        class="widget-settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="widget-settings-title"
      >
        <header class="widget-settings-header">
          <h2 id="widget-settings-title">
            {{
              isNew
                ? "ウィジェット追加"
                : "ウィジェット設定"
            }}
          </h2>

          <button
            type="button"
            class="widget-settings-close"
            aria-label="閉じる"
            @click="close"
          >
            <X :size="22" />
          </button>
        </header>

        <form
          class="widget-settings-form"
          @submit.prevent="save"
        >
          <div class="widget-settings-body">

            <!-- 基本設定 -->

            <section class="widget-settings-section">
              <h3>基本設定</h3>

              <div class="widget-settings-field">
                <label for="widget-title">
                  タイトル
                </label>

                <input
                  id="widget-title"
                  v-model="form.title"
                  type="text"
                  maxlength="255"
                />
              </div>

              <div
                v-if="isIframe"
                class="widget-settings-field"
              >
                <label for="widget-url">
                  URL
                </label>

                <input
                  id="widget-url"
                  v-model="form.url"
                  type="text"
                  placeholder="https://"
                />
              </div>

              <div class="widget-settings-field">
                <label>表示方式</label>

                <div class="widget-settings-options">
                  <label>
                    <input
                      v-model="effectiveDisplayMode"
                      type="radio"
                      value="thumbnail"
                      :disabled="restrictedIframe"
                    />
                    サムネイル
                  </label>

                  <label>
                    <input
                      v-model="effectiveDisplayMode"
                      type="radio"
                      value="button"
                    />
                    ボタン
                  </label>
                </div>
              </div>

              <p
                v-if="restrictedIframe"
                class="widget-settings-information"
              >
                このサイトは埋め込み表示に対応していないため、
                ボタン表示になります。
              </p>

              <div class="widget-settings-field">
                <label>表示状態</label>

                <label class="widget-settings-checkbox">
                  <input
                    v-model="form.pinned"
                    type="checkbox"
                  />
                  ダッシュボードに表示する
                </label>
              </div>
            </section>

            <!-- 表示色 -->

            <section class="widget-settings-section">
              <h3>表示色</h3>

              <div class="widget-settings-color-row">
                <button
                  v-for="color in colors"
                  :key="color"
                  type="button"
                  class="widget-settings-color"
                  :class="{
                    selected: form.color === color,
                  }"
                  :style="{
                    backgroundColor: color,
                  }"
                  :aria-label="color"
                  :aria-pressed="form.color === color"
                  @click="form.color = color"
                />

                <input
                  v-model="form.color"
                  type="color"
                  class="widget-settings-custom-color"
                  aria-label="任意の色を選択"
                />
              </div>

              <div
                class="widget-settings-preview"
                :style="{
                  '--preview-color':
                    form.color || '#3977d5',
                }"
              >
                {{ form.title || "タイトル" }}
              </div>
            </section>

            <!-- 位置とサイズ -->

            <section class="widget-settings-section">
              <h3>位置・サイズ</h3>

              <div class="widget-settings-grid">
                <div class="widget-settings-number">
                  <label for="widget-x">
                    横位置
                  </label>

                  <div class="widget-settings-unit">
                    <input
                      id="widget-x"
                      v-model.number="form.x"
                      type="number"
                      min="0"
                    />
                    <span>px</span>
                  </div>
                </div>

                <div class="widget-settings-number">
                  <label for="widget-y">
                    縦位置
                  </label>

                  <div class="widget-settings-unit">
                    <input
                      id="widget-y"
                      v-model.number="form.y"
                      type="number"
                      min="0"
                    />
                    <span>px</span>
                  </div>
                </div>

                <div class="widget-settings-number">
                  <label for="widget-width">
                    幅
                  </label>

                  <div class="widget-settings-unit">
                    <input
                      id="widget-width"
                      v-model.number="form.width"
                      type="number"
                      min="260"
                    />
                    <span>px</span>
                  </div>
                </div>

                <div class="widget-settings-number">
                  <label for="widget-height">
                    高さ
                  </label>

                  <div class="widget-settings-unit">
                    <input
                      v-if="
                        effectiveDisplayMode ===
                        'thumbnail'
                      "
                      id="widget-height"
                      v-model.number="form.height"
                      type="number"
                      min="160"
                    />

                    <input
                      v-else
                      id="widget-height"
                      type="number"
                      :value="56"
                      disabled
                    />

                    <span>px</span>
                  </div>
                </div>
              </div>

              <div class="widget-settings-field">
                <label for="widget-order">
                  表示順
                </label>

                <input
                  id="widget-order"
                  v-model.number="form.order"
                  class="widget-settings-order"
                  type="number"
                  min="0"
                />
              </div>
            </section>

            <p
              v-if="errorMessage"
              class="widget-settings-error"
              role="alert"
            >
              {{ errorMessage }}
            </p>
          </div>

          <footer class="widget-settings-footer">
            <button
              v-if="canDelete"
              type="button"
              class="widget-settings-delete"
              @click="deleteWidget"
            >
              削除
            </button>

            <button
              type="button"
              class="widget-settings-cancel"
              @click="close"
            >
              キャンセル
            </button>

            <button
              type="submit"
              class="widget-settings-save"
            >
              保存
            </button>
          </footer>
        </form>
      </section>
    </div>
  </Teleport>
</template>
