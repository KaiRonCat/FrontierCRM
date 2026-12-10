<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";

import {
  Info,
  TriangleAlert,
  CircleX,
  CircleHelp,
  X,
} from "@lucide/vue";

import "./MessageModal.css";

type MessageType =
  | "info"
  | "warning"
  | "error"
  | "confirm";

interface MessageDetail {
  label: string;
  value: string | number;
}

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    type?: MessageType;
    title?: string;
    message?: string;
    details?: MessageDetail[];
    description?: string;
    confirmText?: string;
    cancelText?: string;
    showCancel?: boolean;
    danger?: boolean;
  }>(),
  {
    type: "info",
    title: "",
    message: "",
    details: () => [],
    description: "",
    confirmText: "OK",
    cancelText: "キャンセル",
    showCancel: false,
    danger: false,
  }
);

const emit = defineEmits<{
  (event: "update:modelValue", value: boolean): void;
  (event: "confirm"): void;
  (event: "cancel"): void;
}>();

const confirmButtonRef =
  ref<HTMLButtonElement | null>(null);

const cancelButtonRef =
  ref<HTMLButtonElement | null>(null);

const modalRef =
  ref<HTMLElement | null>(null);

let previousFocusedElement:
  HTMLElement | null = null;

// メッセージの種類に応じたアイコン

const messageIcon = computed(() => {
  if (props.danger) {
    return TriangleAlert;
  }

  switch (props.type) {
    case "warning":
      return TriangleAlert;

    case "error":
      return CircleX;

    case "confirm":
      return CircleHelp;

    default:
      return Info;
  }
});

// タイトル未指定時の表示

const displayTitle = computed(() => {
  if (props.title) return props.title;

  switch (props.type) {
    case "warning":
      return "警告";

    case "error":
      return "エラー";

    case "confirm":
      return "確認";

    default:
      return "お知らせ";
  }
});

// キャンセルボタンの表示

const displayCancel = computed(
  () =>
    props.showCancel ||
    props.type === "confirm"
);

// OK・確認ボタン

function confirm(): void {
  emit("update:modelValue", false);
  emit("confirm");
}

// キャンセル・閉じるボタン

function cancel(): void {
  emit("update:modelValue", false);
  emit("cancel");
}

// キーボード操作

function handleKeydown(
  event: KeyboardEvent
): void {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();

    cancel();

    return;
  }

  // モーダル外へのフォーカス移動を防止

  if (event.key === "Tab") {
    const elements =
      modalRef.value?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [tabindex="0"]'
      );

    if (!elements?.length) return;

    const first = elements[0];
    const last =
      elements[elements.length - 1];

    if (
      event.shiftKey &&
      document.activeElement === first
    ) {
      event.preventDefault();
      last?.focus();

    } else if (
      !event.shiftKey &&
      document.activeElement === last
    ) {
      event.preventDefault();
      first?.focus();
    }
  }
}

// モーダル表示時のフォーカス管理

watch(
  () => props.modelValue,

  async (open) => {
    if (open) {
      previousFocusedElement =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;

      await nextTick();

      if (!props.modelValue) return;

      if (displayCancel.value) {
        cancelButtonRef.value?.focus();
      } else {
        confirmButtonRef.value?.focus();
      }

    } else {
      await nextTick();

      if (props.modelValue) return;

      previousFocusedElement?.focus();

      previousFocusedElement = null;
    }
  },

  {
    immediate: true,
  }
);
</script>

<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      class="message-modal-overlay"
    >
      <section
        ref="modalRef"

        class="message-modal"

        :class="[
          `message-modal--${type}`,
          {
            'message-modal--danger': danger
          }
        ]"

        role="alertdialog"
        aria-modal="true"
        :aria-label="displayTitle"

        @keydown="handleKeydown"
      >
        <!-- ヘッダー -->

        <header class="message-modal-header">
          <div class="message-modal-title">

            <component
              :is="messageIcon"
              class="message-modal-icon"
              :size="26"
              aria-hidden="true"
            />

            <h2>
              {{ displayTitle }}
            </h2>
          </div>

          <button
            type="button"
            class="message-modal-close"
            aria-label="閉じる"
            @click="cancel"
          >
            <X
              :size="22"
              aria-hidden="true"
            />
          </button>
        </header>

        <!-- メッセージ本文 -->

        <div class="message-modal-body">

          <p
            v-if="message"
            class="message-modal-message"
          >
            {{ message }}
          </p>

          <!-- 詳細情報 -->

          <dl
            v-if="details.length > 0"
            class="message-modal-details"
          >
            <div
              v-for="(detail, index) in details"
              :key="index"
              class="message-modal-detail-row"
            >
              <dt>
                {{ detail.label }}
              </dt>

              <dd>
                {{ detail.value }}
              </dd>
            </div>
          </dl>

          <!-- 補足説明 -->

          <p
            v-if="description"
            class="message-modal-description"
          >
            {{ description }}
          </p>

          <!-- 任意の追加内容 -->

          <slot />
        </div>

        <!-- 操作ボタン -->

        <footer class="message-modal-footer">

          <button
            v-if="displayCancel"
            ref="cancelButtonRef"
            type="button"
            class="message-modal-cancel"
            @click="cancel"
          >
            {{ cancelText }}
          </button>

          <button
            ref="confirmButtonRef"
            type="button"
            class="message-modal-confirm"
            @click="confirm"
          >
            {{ confirmText }}
          </button>

        </footer>
      </section>
    </div>
  </Teleport>
</template>
