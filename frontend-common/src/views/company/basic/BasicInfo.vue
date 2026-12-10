<script setup lang="ts">
import type {
  CompanyHeaderFields,
  CompanyHeaderField,
  CompanyHeaderOptions,
  SoftwareMaster,
} from "../../../composables/useCompanyHeader";

import CompanyContractFields from "../../../components/CompanyContractFields.vue";
import CompanyLocationFields from "../../../components/CompanyLocationFields.vue";

import "./BasicInfo.css";

defineProps<{
  companyData: Record<string, unknown>;
  companyFields: CompanyHeaderFields | null;
  companyOptions: CompanyHeaderOptions;
  softwareMaster: SoftwareMaster[];
  companyContractAuto: boolean;
  companyDisabled: boolean;
}>();

const emit = defineEmits<{
  (
    e: "update-company-field",
    field: CompanyHeaderField,
    value: string
  ): void;
}>();

function updateField(
  field: CompanyHeaderField,
  value: string
): void {
  emit("update-company-field", field, value);
}

function updateMemo(event: Event): void {
  const target = event.target as HTMLTextAreaElement;

  updateField("sales_note", target.value);
}
</script>

<template>
  <div class="basic-info">

    <!-- 契約情報 -->
    <CompanyContractFields
      v-if="companyFields"
      :fields="companyFields"
      :options="companyOptions"
      :software-master="softwareMaster"
      :contract-auto="companyContractAuto"
      :disabled="companyDisabled"
      @update-field="updateField"
    />

    <!-- 所在地情報 -->
    <CompanyLocationFields
      v-if="companyFields"
      :fields="companyFields"
      :disabled="companyDisabled"
      @update-field="updateField"
    />

    <!-- メモ・特記事項 -->
    <div class="company-memo-section">

      <label class="company-memo-title">
        メモ・特記事項
      </label>

      <textarea
        class="company-memo-input"
        aria-label="メモ・特記事項"
        :value="
          companyFields?.sales_note ??
          String(companyData.sales_note ?? '')
        "
        :disabled="companyDisabled"
        @input="updateMemo"
      ></textarea>

    </div>

  </div>
</template>
