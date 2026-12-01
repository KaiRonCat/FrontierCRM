<script setup lang="ts">
import "./LegacyInfo.css";

interface LegacyData {
  id: string;
  hardware_text?: string;
  pc_text?: string;
  printer_text?: string;
  soft_text?: string;
  internet?: string;
  virus_soft?: string;
  houshou?: string;
  webupdate?: string;
}

interface LegacyField {
  key: keyof LegacyData;
  label: string;
  wide?: boolean;
}

const props = defineProps<{
  records: LegacyData[];
}>();

const fields: LegacyField[] = [
  { key: "hardware_text", label: "ハードウェア情報", wide: true },
  { key: "pc_text", label: "パソコン情報", wide: true },
  { key: "printer_text", label: "プリンター情報", wide: true },
  { key: "soft_text", label: "ソフトウェア情報", wide: true },
  { key: "internet", label: "インターネット" },
  { key: "virus_soft", label: "ウイルス対策ソフト" },
  { key: "houshou", label: "保守" },
  { key: "webupdate", label: "Web更新" },
];

const displayValue = (value?: string | null): string => {
  return value?.trim() || "—";
};
</script>

<template>
  <section class="legacy-info">
    <div class="legacy-info-header">
      <div>
        <h3>旧システム情報</h3>
        <p class="legacy-info-description">
          旧システムに登録されていた機器・ソフトウェアなどの情報です。
        </p>
      </div>

      <span class="legacy-info-count">
        {{ props.records.length }} 件
      </span>
    </div>

    <div v-if="props.records.length === 0" class="legacy-info-empty">
      旧システム情報は登録されていません。
    </div>

    <div v-else class="legacy-info-list">
      <article
        v-for="(record, index) in props.records"
        :key="record.id"
        class="legacy-info-card"
      >
        <div class="legacy-info-card-header">
          <h4>旧システム情報 {{ index + 1 }}</h4>
        </div>

        <div class="legacy-info-grid">
          <div
            v-for="field in fields"
            :key="field.key"
            class="legacy-info-field"
            :class="{ 'legacy-info-field-wide': field.wide }"
          >
            <span class="legacy-info-label">
              {{ field.label }}
            </span>

            <span class="legacy-info-value">
              {{ displayValue(record[field.key] as string | undefined) }}
            </span>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>