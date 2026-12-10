<script setup lang="ts">
import "./Deliveries.css";

interface Delivery {
  id: string;
  category_id?: string;
  delivery_date?: unknown;
  start_date?: unknown;
  end_date?: unknown;
  years?: number | string;
  amount?: number | string;
  has_maintenance?: boolean | null;
}

interface DeliveryCategory {
  id: string;
  category_name?: string;
  show_delivery_date?: boolean;
  show_start_date?: boolean;
  show_end_date?: boolean;
  show_years?: boolean;
  show_amount?: boolean;
  show_has_maintenance?: boolean;
}

type DeliveryField =
  | "delivery_date"
  | "start_date"
  | "end_date"
  | "years"
  | "amount"
  | "has_maintenance";

const props = defineProps<{
  deliveries: Delivery[];
  categories: DeliveryCategory[];
  disabled?: boolean;
}>();

const emit = defineEmits<{
  (
    e: "update-field",
    id: string,
    field: DeliveryField,
    value: string | boolean | null
  ): void;
}>();

function getCategory(categoryId?: string) {
  return props.categories.find(
    (category) => category.id === categoryId
  );
}

function isMaintenanceSoftware(
  categoryId?: string
): boolean {
  return (
    getCategory(categoryId)?.category_name ===
    "整備ソフト"
  );
}

function inputDate(value: unknown): string {
  if (!value) return "";

  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return value;
  }

  let date: Date | null = null;

  if (value instanceof Date) {
    date = value;
  } else if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof value.toDate === "function"
  ) {
    date = value.toDate();
  } else if (
    typeof value === "object" &&
    value !== null &&
    "_seconds" in value &&
    typeof value._seconds === "number"
  ) {
    date = new Date(value._seconds * 1000);
  } else if (
    typeof value === "string" ||
    typeof value === "number"
  ) {
    date = new Date(value);
  }

  if (!date || Number.isNaN(date.getTime())) {
    return "";
  }

  const parts = new Intl.DateTimeFormat(
    "en-CA",
    {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).formatToParts(date);

  const year = parts.find(
    (part) => part.type === "year"
  )?.value;

  const month = parts.find(
    (part) => part.type === "month"
  )?.value;

  const day = parts.find(
    (part) => part.type === "day"
  )?.value;

  return `${year}-${month}-${day}`;
}

function amountValue(
  value: number | string | undefined
): string {
  if (value == null || value === "") {
    return "";
  }

  return String(value).replace(/\.0+$/, "");
}

function updateField(
  id: string,
  field: DeliveryField,
  event: Event
): void {
  const target =
    event.target as HTMLInputElement;

  emit(
    "update-field",
    id,
    field,
    target.value === ""
      ? null
      : target.value
  );
}

function maintenanceValue(
  value: boolean | null | undefined
): string {
  if (value === true) return "true";
  if (value === false) return "false";

  return "";
}

function updateMaintenance(
  id: string,
  event: Event
): void {
  const target =
    event.target as HTMLSelectElement;

  emit(
    "update-field",
    id,
    "has_maintenance",
    target.value === ""
      ? null
      : target.value === "true"
  );
}
</script>

<template>
  <section class="deliveries">

    <div
      v-if="deliveries.length === 0"
      class="deliveries-empty"
    >
      納品物情報は登録されていません。
    </div>

    <div v-else class="deliveries-list">

      <article
        v-for="delivery in deliveries"
        :key="delivery.id"
        class="delivery-card"
      >

        <div class="delivery-card-header">
          <h4>
            {{
              getCategory(delivery.category_id)
                ?.category_name || "納品物"
            }}
          </h4>
        </div>

        <div
          class="delivery-layout"
          :class="{
            'delivery-layout-software':
              isMaintenanceSoftware(
                delivery.category_id
              ) && !!$slots.software
          }"
        >

          <div
            v-if="
              isMaintenanceSoftware(
                delivery.category_id
              ) && $slots.software
            "
            class="delivery-software"
          >
            <slot name="software" />
          </div>

          <div class="delivery-fields">

            <label
              v-if="getCategory(delivery.category_id)?.show_delivery_date"
              class="delivery-field"
            >
              <span class="delivery-label">
                納品日
              </span>

              <input
                type="date"
                class="delivery-value"
                :value="inputDate(delivery.delivery_date)"
                :disabled="disabled"
                @input="updateField(delivery.id, 'delivery_date', $event)"
              />
            </label>

            <label
              v-if="getCategory(delivery.category_id)?.show_start_date"
              class="delivery-field"
            >
              <span class="delivery-label">
                契約開始日
              </span>

              <input
                type="date"
                class="delivery-value"
                :value="inputDate(delivery.start_date)"
                :disabled="disabled"
                @input="updateField(delivery.id, 'start_date', $event)"
              />
            </label>

            <label
              v-if="getCategory(delivery.category_id)?.show_end_date"
              class="delivery-field"
            >
              <span class="delivery-label">
                契約終了日
              </span>

              <input
                type="date"
                class="delivery-value"
                :value="inputDate(delivery.end_date)"
                :disabled="disabled"
                @input="updateField(delivery.id, 'end_date', $event)"
              />
            </label>

            <label
              v-if="getCategory(delivery.category_id)?.show_years"
              class="delivery-field"
            >
              <span class="delivery-label">
                年数
              </span>

              <input
                type="number"
                step="any"
                class="delivery-value"
                :value="delivery.years ?? ''"
                :disabled="disabled"
                @input="updateField(delivery.id, 'years', $event)"
              />
            </label>

            <label
              v-if="getCategory(delivery.category_id)?.show_amount"
              class="delivery-field"
            >
              <span class="delivery-label">
                金額
              </span>

              <input
                type="number"
                step="any"
                class="delivery-value delivery-amount"
                :value="amountValue(delivery.amount)"
                :disabled="disabled"
                @input="updateField(delivery.id, 'amount', $event)"
              />
            </label>

            <label
              v-if="getCategory(delivery.category_id)?.show_has_maintenance"
              class="delivery-field"
            >
              <span class="delivery-label">
                保守契約
              </span>

              <select
                class="delivery-value"
                :value="maintenanceValue(delivery.has_maintenance)"
                :disabled="disabled"
                @change="updateMaintenance(delivery.id, $event)"
              >
                <option value=""></option>
                <option value="true">あり</option>
                <option value="false">なし</option>
              </select>
            </label>

          </div>

        </div>

      </article>

    </div>

  </section>
</template>
