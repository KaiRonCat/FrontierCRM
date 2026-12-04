
<script setup lang="ts">
import { ref } from "vue";
import "./VisitHistory.css";

interface VisitRecord {
  id: string;
  date?: unknown;
  title?: string;
  category?: string;
  user_name?: string;
  content?: string;
  updated_at?: unknown;
  deleted_at?: unknown;
}

const props = defineProps<{
  visits: VisitRecord[];
}>();

const expandedVisits = ref<Set<string>>(new Set());

const displayValue = (value?: string | null): string => {
  return value?.trim() || "—";
};

const getTitle = (visit: VisitRecord): string => {
  return visit.title?.trim() || "";
};

const getSummary = (visit: VisitRecord): string => {
  const content = visit.content?.trim() || "";

  if (content.length <= 32) return content;

  return `${content.slice(0, 32)}…`;
};

const toggleVisit = (id: string): void => {
  const next = new Set(expandedVisits.value);

  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }

  expandedVisits.value = next;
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
        <button
          type="button"
          class="visit-history-row"
          :aria-expanded="expandedVisits.has(visit.id)"
          @click="toggleVisit(visit.id)"
        >
          <span class="visit-history-date">
            {{ formatDate(visit.date) }}
          </span>

          <span class="visit-history-summary">
            <span
              class="visit-history-summary-title"
              :class="{ 'is-empty': !getTitle(visit) }"
            >
              {{ getTitle(visit) || "－" }}
            </span>

            <span class="visit-history-summary-content">
              {{ getSummary(visit) }}
            </span>
          </span>

          <span class="visit-history-category">
            {{ displayValue(visit.category) }}
          </span>

          <span class="visit-history-user">
            {{ displayValue(visit.user_name) }}
          </span>

          <span
            class="visit-history-toggle"
            :class="{ 'is-expanded': expandedVisits.has(visit.id) }"
            aria-hidden="true"
          >
            <svg viewBox="0 0 20 20" fill="none">
              <path
                d="M5 7.5L10 12.5L15 7.5"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
        </button>

        <div
          v-if="expandedVisits.has(visit.id)"
          class="visit-history-details"
        >
          <div class="visit-history-body">
            <div
              v-if="visit.title?.trim()"
              class="visit-history-field"
            >
              <span class="visit-history-label">タイトル・問い合わせ</span>
              <p class="visit-history-value">
                {{ visit.title }}
              </p>
            </div>

            <div class="visit-history-field">
              <span class="visit-history-label">内容</span>
              <p class="visit-history-value">
                {{ displayValue(visit.content) }}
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
              class="visit-history-deleted-label"
            >
              削除済み：{{ formatDate(visit.deleted_at) }}
            </span>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>
