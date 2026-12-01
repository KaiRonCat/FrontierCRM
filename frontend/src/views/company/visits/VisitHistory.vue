<script setup lang="ts">
import "./VisitHistory.css";

interface VisitRecord {
  id: string;
  date?: unknown;
  category?: string;
  history_type?: string;
  user_name?: string;
  content?: string;
  inquiry?: string;
  updated_at?: unknown;
  deleted_at?: unknown;
}

const props = defineProps<{
  visits: VisitRecord[];
}>();

const displayValue = (value?: string | null): string => {
  return value?.trim() || "—";
};

const formatDate = (value: unknown): string => {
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
    return displayValue(String(value));
  }

  return new Intl.DateTimeFormat("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
};
</script>

<template>
  <section class="visit-history">
    <div class="visit-history-header">
      <div>
        <h3>訪問・作業履歴</h3>
        <p class="visit-history-description">
          この会社に登録されている訪問・問い合わせ・作業の履歴です。
        </p>
      </div>

      <span class="visit-history-count">
        {{ props.visits.length }} 件
      </span>
    </div>

    <div v-if="props.visits.length === 0" class="visit-history-empty">
      訪問・作業履歴は登録されていません。
    </div>

    <div v-else class="visit-history-list">
      <article
        v-for="visit in props.visits"
        :key="visit.id"
        class="visit-history-card"
        :class="{ 'visit-history-card-deleted': !!visit.deleted_at }"
      >
        <div class="visit-history-card-header">
          <div class="visit-history-card-heading">
            <span class="visit-history-date">
              {{ formatDate(visit.date) }}
            </span>

            <span
              v-if="visit.category"
              class="visit-history-badge"
            >
              {{ visit.category }}
            </span>

            <span
              v-if="visit.history_type"
              class="visit-history-type"
            >
              {{ visit.history_type }}
            </span>
          </div>

          <span class="visit-history-user">
            担当：{{ displayValue(visit.user_name) }}
          </span>
        </div>

        <div class="visit-history-body">
          <div class="visit-history-field">
            <span class="visit-history-label">内容</span>
            <p class="visit-history-value">
              {{ displayValue(visit.content) }}
            </p>
          </div>

          <div
            v-if="visit.inquiry"
            class="visit-history-field"
          >
            <span class="visit-history-label">問い合わせ・補足</span>
            <p class="visit-history-value">
              {{ visit.inquiry }}
            </p>
          </div>
        </div>

        <div
          v-if="visit.updated_at || visit.deleted_at"
          class="visit-history-footer"
        >
          <span v-if="visit.updated_at">
            更新：{{ formatDate(visit.updated_at) }}
          </span>

          <span
            v-if="visit.deleted_at"
            class="visit-history-deleted"
          >
            削除済み：{{ formatDate(visit.deleted_at) }}
          </span>
        </div>
      </article>
    </div>
  </section>
</template>