<script setup lang="ts">
import {
  ref,
  onMounted,
} from "vue";

import {
  getVisitHistoryList,
  type VisitHistoryListRecord,
} from "../../data/adminApi";

import HistoryMatrix from "./HistoryMatrix.vue";

import "./HistoryMatrixPreview.css";

const visits = ref<
  VisitHistoryListRecord[]
>([]);

const startDate = ref("");
const endDate = ref("");

const loading = ref(true);
const errorMessage = ref("");

function setCurrentMonth(): void {
  const parts = new Intl.DateTimeFormat(
    "ja-JP",
    {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
    }
  ).formatToParts(new Date());

  const year = Number(
    parts.find(
      (part) => part.type === "year"
    )?.value
  );

  const month = Number(
    parts.find(
      (part) => part.type === "month"
    )?.value
  );

  startDate.value = new Date(
    Date.UTC(year, month - 1, 1)
  ).toISOString().slice(0, 10);

  endDate.value = new Date(
    Date.UTC(year, month, 0)
  ).toISOString().slice(0, 10);
}

async function loadHistory(): Promise<void> {
  loading.value = true;
  errorMessage.value = "";

  setCurrentMonth();

  try {
    const result =
      await getVisitHistoryList(
        startDate.value,
        endDate.value
      );

    visits.value = result.visits;

  } catch (error) {
    visits.value = [];

    errorMessage.value =
      error instanceof Error
        ? error.message
        : "対応表を取得できませんでした。";

  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadHistory();
});
</script>

<template>
  <div class="history-matrix-preview">

    <div
      v-if="loading"
      class="history-matrix-preview-message"
    >
      読み込み中...
    </div>

    <div
      v-else-if="errorMessage"
      class="history-matrix-preview-message is-error"
    >
      {{ errorMessage }}
    </div>

    <HistoryMatrix
      v-else
      :visits="visits"
      :start-date="startDate"
      :end-date="endDate"
    />

  </div>
</template>
