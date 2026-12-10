<script setup lang="ts">
import { computed } from "vue";

import EditableSelect from "./EditableSelect.vue";

import type {
  CompanyHeaderFields,
  CompanyHeaderField,
  CompanyHeaderOptions,
  SoftwareMaster,
} from "../composables/useCompanyHeader";

import "./CompanyContractFields.css";

const props = defineProps<{
  fields: CompanyHeaderFields;
  options: CompanyHeaderOptions;
  softwareMaster: SoftwareMaster[];
  contractAuto: boolean;
  disabled: boolean;
}>();

const emit = defineEmits<{
  (
    event: "update-field",
    field: CompanyHeaderField,
    value: string
  ): void;
}>();

const markOptions = [
  "〇",
  "✕",
];

const textFields: {
  key: CompanyHeaderField;
  label: string;
}[] = [
  {
    key: "shitei_koujou",
    label: "指定",
  },
  {
    key: "ninshou_koujou",
    label: "認証",
  },
  {
    key: "shinkoukai",
    label: "振興",
  },
  {
    key: "group_name",
    label: "車体",
  },
  {
    key: "rank",
    label: "ランク",
  },
];

function getOptions(
  field: CompanyHeaderField
): string[] {
  if (field === "group_name") {
    return props.options.group_name;
  }

  if (field === "rank") {
    return props.options.rank;
  }

  return markOptions;
}

// 整備ソフトの表示対象
const maintenanceSoftware = computed(
  () =>
    props.softwareMaster.filter(
      (software) => {
        if (software.visible === false) {
          return false;
        }

        const purpose =
          software.purpose ?? "";

        return (
          purpose.includes("整備") ||
          purpose.includes("両方")
        );
      }
    )
);

// 鈑金ソフトの表示対象
const bodySoftware = computed(
  () =>
    props.softwareMaster.filter(
      (software) => {
        if (software.visible === false) {
          return false;
        }

        const purpose =
          software.purpose ?? "";

        return (
          purpose.includes("鈑金") ||
          purpose.includes("板金") ||
          purpose.includes("両方")
        );
      }
    )
);

const softwareFields = computed(
  () => [
    {
      key: "software_id" as const,
      label: "整備",
      options: maintenanceSoftware.value,
    },
    {
      key: "b_software_id" as const,
      label: "鈑金",
      options: bodySoftware.value,
    },
  ]
);

const contractExpired = computed(
  () => {
    const end =
      props.fields.software_end_date;

    if (!end) {
      return false;
    }

    const parts =
      new Intl.DateTimeFormat(
        "ja-JP",
        {
          timeZone: "Asia/Tokyo",
          year: "numeric",
          month: "2-digit",
        }
      ).formatToParts(new Date());

    const year = parts.find(
      (part) => part.type === "year"
    )?.value;

    const month = parts.find(
      (part) => part.type === "month"
    )?.value;

    if (!year || !month) {
      return false;
    }

    return end < `${year}-${month}`;
  }
);

function updateField(
  field: CompanyHeaderField,
  value: string
): void {
  if (props.disabled) {
    return;
  }

  emit(
    "update-field",
    field,
    value
  );
}

function updateInput(
  field: CompanyHeaderField,
  event: Event
): void {
  const target =
    event.target as
      | HTMLInputElement
      | HTMLSelectElement;

  updateField(
    field,
    target.value
  );
}

function updateYears(
  event: Event
): void {
  const target =
    event.target as HTMLInputElement;

  const value = target.value;

  if (
    value !== "" &&
    !/^[1-9]\d{0,2}$/.test(value)
  ) {
    target.value =
      props.fields.software_years;

    return;
  }

  updateField(
    "software_years",
    value
  );
}

function softwareLabel(
  software: SoftwareMaster
): string {
  return (
    software.name_short ||
    software.name ||
    String(software.id)
  );
}

// 非表示ソフトを含めて登録済みソフトの名称を取得
function registeredSoftwareLabel(
  id: string
): string {
  const software =
    props.softwareMaster.find(
      (item) =>
        String(item.id) === id
    );

  return software
    ? softwareLabel(software)
    : id;
}

function hasSoftware(
  options: SoftwareMaster[],
  id: string
): boolean {
  return options.some(
    (software) =>
      String(software.id) === id
  );
}
</script>

<template>
  <div class="company-contract-fields">
    <!-- 指定・認証・振興・車体・ランク -->
    <div
      v-for="field in textFields"
      :key="field.key"
      class="
        company-contract-field
        company-contract-field-small
      "
      :class="{
        'company-contract-field-rank':
          field.key === 'rank',
      }"
    >
      <div class="company-contract-label">
        {{ field.label }}
      </div>

      <EditableSelect
        :model-value="fields[field.key]"
        :options="getOptions(field.key)"
        :disabled="disabled"
        :max-length="
          field.key === 'rank' ? 10 : 255
        "
        :full-width="field.key === 'rank'"
        @update:model-value="
          updateField(field.key, $event)
        "
      />
    </div>

    <!-- 整備・鈑金 -->
    <div
      v-for="field in softwareFields"
      :key="field.key"
      class="
        company-contract-field
        company-contract-field-software
      "
    >
      <div class="company-contract-label">
        {{ field.label }}
      </div>

      <select
        class="company-contract-input"
        :value="fields[field.key]"
        :disabled="disabled"
        :aria-label="field.label"
        @change="
          updateInput(field.key, $event)
        "
      >
        <option value=""></option>

        <!-- 登録済みの非表示ソフト -->
        <option
          v-if="
            fields[field.key] &&
            !hasSoftware(
              field.options,
              fields[field.key]
            )
          "
          :value="fields[field.key]"
          disabled
          hidden
        >
          {{
            registeredSoftwareLabel(
              fields[field.key]
            )
          }}
        </option>

        <!-- 表示設定が有効なソフト -->
        <option
          v-for="software in field.options"
          :key="software.id"
          :value="String(software.id)"
        >
          {{ softwareLabel(software) }}
        </option>
      </select>
    </div>

    <!-- 契約開始 -->
    <div
      class="
        company-contract-field
        company-contract-field-month
      "
    >
      <div class="company-contract-label">
        契約開始
      </div>

      <input
        type="month"
        class="company-contract-input"
        aria-label="契約開始"
        min="1000-01"
        max="9999-12"
        :value="fields.software_start_date"
        :disabled="disabled"
        @input="
          updateInput(
            'software_start_date',
            $event
          )
        "
      />
    </div>

    <!-- 年数 -->
    <div
      class="
        company-contract-field
        company-contract-field-small
      "
    >
      <div class="company-contract-label">
        年数
      </div>

      <input
        type="text"
        inputmode="numeric"
        maxlength="3"
        class="company-contract-input"
        aria-label="年数"
        :value="fields.software_years"
        :disabled="disabled"
        @input="updateYears"
      />
    </div>

    <!-- 契約終了 -->
    <div
      class="
        company-contract-field
        company-contract-field-month
      "
      :class="{
        'company-contract-calculated':
          contractAuto,

        'company-contract-expired':
          contractExpired,
      }"
    >
      <div class="company-contract-label">
        契約終了
      </div>

      <input
        v-if="contractAuto"
        type="text"
        class="company-contract-input"
        aria-label="契約終了"
        :value="
          fields.software_end_date
            .replace('-', '/')
        "
        :disabled="disabled"
        readonly
      />

      <input
        v-else
        type="month"
        class="company-contract-input"
        aria-label="契約終了"
        min="1000-01"
        max="9999-12"
        :value="fields.software_end_date"
        :disabled="disabled"
        @input="
          updateInput(
            'software_end_date',
            $event
          )
        "
      />
    </div>
  </div>
</template>
