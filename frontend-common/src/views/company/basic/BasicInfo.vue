
<script setup lang="ts">
import "./BasicInfo.css";

interface SoftwareMaster {
  id: string;
  name_short?: string;
}

const props = defineProps<{
  companyData: Record<string, unknown>;
  softwareMasters: SoftwareMaster[];
}>();

interface Field {
  label: string;
  key: string;
  date?: boolean;
  multiline?: boolean;
  software?: boolean;
  postal?: boolean;
}

interface FieldGroup {
  title: string;
  fields: Field[];
}

const groups: FieldGroup[] = [
  {
    title: "会社情報",
    fields: [
/*       { label: "会社名", key: "name" }, */
/*       { label: "フリガナ", key: "kana" }, */
      { label: "郵便番号", key: "postal_code", postal: true },
      { label: "住所1", key: "address1", multiline: true },
      { label: "住所2", key: "address2", multiline: true },
      { label: "電話番号", key: "tel" },
      { label: "FAX", key: "fax" },
      { label: "URL", key: "url" },
      { label: "担当者名", key: "rep_name" },
      { label: "販売元", key: "dealer" },
    ],
  },
  {
    title: "認証・指定・所属情報",
    fields: [
      { label: "認証工場", key: "ninshou_koujou" },
      { label: "指定工場", key: "shitei_koujou" },
      { label: "振興会", key: "shinkoukai" },
      { label: "ランク", key: "rank" },
      { label: "グループ名", key: "group_name" },
      { label: "電話帳", key: "denwachou" },
    ],
  },
  {
    title: "ソフトウェア・契約情報",
    fields: [
      { label: "Soft（整備ソフト）", key: "software_id", software: true },
      { label: "B-Soft（鈑金ソフト）", key: "b_software_id", software: true },
      { label: "ソフトウェア開始日", key: "software_start_date", date: true },
      { label: "ソフトウェア終了日", key: "software_end_date", date: true },
      { label: "ソフトウェア年数", key: "software_years" },
      { label: "納品日", key: "delivery_date", date: true },
      { label: "カレンダー数量", key: "calendar_quantity" },
      { label: "会社ID", key: "party_id2" },
    ],
  },
  {
    title: "メモ・管理情報",
    fields: [
      { label: "顧客メモ", key: "customer_note", multiline: true },
      { label: "営業メモ", key: "sales_note", multiline: true },
      { label: "登録日時", key: "created_at", date: true },
      { label: "更新日時", key: "updated_at", date: true },
    ],
  },
];

function formatDate(value: unknown): string {
  if (!value) return "—";

  let date: Date | null = null;

  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "string") {
    date = new Date(value);
  } else if (typeof value === "object") {
    const item = value as Record<string, unknown>;

    if (typeof item.toDate === "function") {
      date = (item.toDate as () => Date)();
    } else if (typeof item._seconds === "number") {
      date = new Date(item._seconds * 1000);
    }
  }

  if (!date || Number.isNaN(date.getTime())) {
    return formatValue(value);
  }

  return new Intl.DateTimeFormat("ja-JP").format(date);
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (typeof value === "object") {
    const item = value as Record<string, unknown>;

    if (typeof item.toDate === "function") {
      return formatDate((item.toDate as () => Date)());
    }

    if (typeof item._seconds === "number") {
      return formatDate(new Date(item._seconds * 1000));
    }
  }

  return String(value);
}

function formatPostalCode(value: unknown): string {
  const postalCode = formatValue(value);

  if (postalCode === "—") {
    return postalCode;
  }

  const digits = postalCode.replace(/-/g, "");

  if (/^\d{7}$/.test(digits)) {
    return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  }

  return postalCode;
}

function formatSoftwareName(value: unknown): string {
  if (typeof value !== "string" || value === "") {
    return "—";
  }

  const software = props.softwareMasters.find(
    (item) => item.id === value
  );

  return software?.name_short || "未登録";
}
</script>

<template>
  <section class="basic-info">
    <div
      v-for="group in groups"
      :key="group.title"
      class="basic-info-group"
    >
      <h3 class="basic-info-group-title">
        {{ group.title }}
      </h3>

      <div class="basic-info-grid">
        <div
          v-for="field in group.fields"
          :key="field.key"
          class="basic-info-item"
          :class="{ 'basic-info-item-wide': field.multiline }"
        >
          <span class="basic-info-label">
            {{ field.label }}
          </span>

          <span
            class="basic-info-value"
            :class="{ 'basic-info-multiline': field.multiline }"
          >
            {{
              field.software
                ? formatSoftwareName(props.companyData[field.key])
                : field.date
                  ? formatDate(props.companyData[field.key])
                  : field.postal
                    ? formatPostalCode(props.companyData[field.key])
                    : formatValue(props.companyData[field.key])
            }}
          </span>
        </div>
      </div>
    </div>
  </section>
</template>
