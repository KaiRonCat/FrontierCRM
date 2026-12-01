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
  has_maintenance?: boolean;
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

const props = defineProps<{
  deliveries: Delivery[];
  categories: DeliveryCategory[];
}>();

const getCategory = (categoryId?: string) => {
  return props.categories.find((category) => category.id === categoryId);
};

const displayValue = (value: unknown): string => {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (typeof value === "boolean") {
    return value ? "あり" : "なし";
  }

  return String(value);
};

const displayDate = (value: unknown): string => {
  if (!value) return "—";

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
  } else if (typeof value === "string" || typeof value === "number") {
    date = new Date(value);
  }

  if (!date || Number.isNaN(date.getTime())) {
    return displayValue(value);
  }

  return date.toLocaleDateString("ja-JP");
};
</script>

<template>
  <section class="deliveries">
    <div class="deliveries-header">
      <div>
        <h3>納品物・保守情報</h3>
        <p class="deliveries-description">
          登録されている納品物と契約・保守情報です。
        </p>
      </div>

      <span class="deliveries-count">
        {{ props.deliveries.length }} 件
      </span>
    </div>

    <div v-if="props.deliveries.length === 0" class="deliveries-empty">
      納品物情報は登録されていません。
    </div>

    <div v-else class="deliveries-list">
      <article
        v-for="delivery in props.deliveries"
        :key="delivery.id"
        class="delivery-card"
      >
        <div class="delivery-card-header">
          <h4>
            {{ getCategory(delivery.category_id)?.category_name || "納品物" }}
          </h4>
        </div>

        <div class="delivery-fields">
          <div
            v-if="getCategory(delivery.category_id)?.show_delivery_date"
            class="delivery-field"
          >
            <span class="delivery-label">納品日</span>
            <span class="delivery-value">
              {{ displayDate(delivery.delivery_date) }}
            </span>
          </div>

          <div
            v-if="getCategory(delivery.category_id)?.show_start_date"
            class="delivery-field"
          >
            <span class="delivery-label">契約開始日</span>
            <span class="delivery-value">
              {{ displayDate(delivery.start_date) }}
            </span>
          </div>

          <div
            v-if="getCategory(delivery.category_id)?.show_end_date"
            class="delivery-field"
          >
            <span class="delivery-label">契約終了日</span>
            <span class="delivery-value">
              {{ displayDate(delivery.end_date) }}
            </span>
          </div>

          <div
            v-if="getCategory(delivery.category_id)?.show_years"
            class="delivery-field"
          >
            <span class="delivery-label">年数</span>
            <span class="delivery-value">
              {{ displayValue(delivery.years) }}
            </span>
          </div>

          <div
            v-if="getCategory(delivery.category_id)?.show_amount"
            class="delivery-field"
          >
            <span class="delivery-label">金額</span>
            <span class="delivery-value">
              {{ displayValue(delivery.amount) }}
            </span>
          </div>

          <div
            v-if="getCategory(delivery.category_id)?.show_has_maintenance"
            class="delivery-field"
          >
            <span class="delivery-label">保守契約</span>
            <span class="delivery-value">
              {{ displayValue(delivery.has_maintenance) }}
            </span>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>