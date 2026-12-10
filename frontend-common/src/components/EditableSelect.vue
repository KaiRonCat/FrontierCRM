<script setup lang="ts">
import { computed, ref } from "vue";

import "./EditableSelect.css";

const props = withDefaults(
  defineProps<{
    modelValue: string;
    options: string[];
    disabled?: boolean;
    placeholder?: string;
    maxLength?: number;
    fullWidth?: boolean;
  }>(),
  {
    disabled: false,
    placeholder: "",
    maxLength: 255,
    fullWidth: false,
  }
);

const emit = defineEmits<{
  (
    event: "update:modelValue",
    value: string
  ): void;
}>();

const composing = ref(false);

function normalizeValue(
  value: string
): string {
  if (!props.fullWidth) {
    return value;
  }

  return value
    .replace(
      /[\uFF61-\uFF9F]+/g,
      (part) => part.normalize("NFKC")
    )
    .replace(
      /[!-~]/g,
      (character) =>
        String.fromCharCode(
          character.charCodeAt(0) + 0xFEE0
        )
    )
    .replace(/ /g, "　");
}

const availableOptions = computed(() => {
  return [
    ...new Set(
      props.options
        .map(normalizeValue)
        .filter(
          (value) => value.trim() !== ""
        )
    ),
  ];
});

function updateValue(
  event: Event
): void {
  if (composing.value) {
    return;
  }

  const target =
    event.target as HTMLInputElement;

  const value = normalizeValue(
    target.value
  ).slice(0, props.maxLength);

  target.value = value;

  emit("update:modelValue", value);
}

function finishComposition(
  event: CompositionEvent
): void {
  composing.value = false;

  updateValue(event);
}

function selectValue(
  event: Event
): void {
  const target =
    event.target as HTMLSelectElement;

  emit(
    "update:modelValue",
    normalizeValue(target.value)
  );

  target.value = "";
}
</script>

<template>
  <div
    class="editable-select"
    :class="{
      'editable-select-disabled': disabled,
    }"
  >
    <input
      type="text"
      class="editable-select-input"
      :value="modelValue"
      :placeholder="placeholder"
      :maxlength="maxLength"
      :disabled="disabled"
      autocomplete="off"
      @input="updateValue"
      @compositionstart="composing = true"
      @compositionend="finishComposition"
    />

    <div class="editable-select-arrow">
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>

      <select
        class="editable-select-options"
        :disabled="disabled"
        :aria-label="
          placeholder || '選択肢'
        "
        value=""
        @change="selectValue"
      >
        <option
          value=""
          disabled
        >
          選択してください
        </option>

        <option value="">
          （空欄）
        </option>

        <option
          v-for="option in availableOptions"
          :key="option"
          :value="option"
        >
          {{ option }}
        </option>
      </select>
    </div>
  </div>
</template>
