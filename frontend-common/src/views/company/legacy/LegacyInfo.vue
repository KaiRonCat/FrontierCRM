<script setup lang="ts">
import { computed } from "vue";

import "./LegacyInfo.css";

interface LegacyData {
  id: string;
  hardware_text?: string;
  pc_text?: string;
  printer_text?: string;
  soft_text?: string;
  internet?: string;
  virus_soft?: string;
  hoshou?: string;
  webupdate?: string;
}

type LegacyKey = Exclude<keyof LegacyData, "id">;

const props = defineProps<{
  records: LegacyData[];
  disabled?: boolean;
  softwareOnly?: boolean;
  excludeSoftware?: boolean;
}>();

const emit = defineEmits<{
  (
    e: "update-field",
    id: string,
    field: LegacyKey,
    value: string
  ): void;
}>();

const fields: {
  key: LegacyKey;
  label: string;
  multiline?: boolean;
}[] = [
  {
    key: "hardware_text",
    label: "ハードウェア情報",
    multiline: true,
  },
  {
    key: "pc_text",
    label: "パソコン情報",
    multiline: true,
  },
  {
    key: "printer_text",
    label: "プリンター情報",
    multiline: true,
  },
  {
    key: "soft_text",
    label: "ソフトウェア情報",
    multiline: true,
  },
  {
    key: "internet",
    label: "インターネット",
  },
  {
    key: "virus_soft",
    label: "ウイルス対策ソフト",
  },
  {
    key: "hoshou",
    label: "保守",
  },
  {
    key: "webupdate",
    label: "Web更新",
  },
];

const visibleFields = computed(() => {
  if (props.softwareOnly) {
    return fields.filter(
      (field) => field.key === "soft_text"
    );
  }

  if (props.excludeSoftware) {
    return fields.filter(
      (field) => field.key !== "soft_text"
    );
  }

  return fields;
});

function updateField(
  id: string,
  field: LegacyKey,
  event: Event
): void {
  const target = event.target as
    | HTMLInputElement
    | HTMLTextAreaElement;

  emit(
    "update-field",
    id,
    field,
    target.value
  );
}
</script>

<template>
  <section
    class="legacy-info"
    :class="{
      'legacy-info-software-only':
        softwareOnly
    }"
  >
    <div
      v-if="records.length === 0"
      class="legacy-info-empty"
    >
      旧システム情報は登録されていません。
    </div>

    <div v-else class="legacy-info-list">
      <article
        v-for="record in records"
        :key="record.id"
        class="legacy-info-card"
      >
        <div class="legacy-info-grid">
          <label
            v-for="field in visibleFields"
            :key="field.key"
            class="legacy-info-field"
          >
            <span class="legacy-info-label">
              {{ field.label }}
            </span>

            <textarea
              v-if="field.multiline"
              class="legacy-info-value legacy-info-textarea"
              :value="record[field.key] ?? ''"
              :disabled="disabled"
              @input="updateField(record.id, field.key, $event)"
            ></textarea>

            <input
              v-else
              class="legacy-info-value"
              :value="record[field.key] ?? ''"
              :disabled="disabled"
              @input="updateField(record.id, field.key, $event)"
            />
          </label>
        </div>
      </article>
    </div>
  </section>
</template>
