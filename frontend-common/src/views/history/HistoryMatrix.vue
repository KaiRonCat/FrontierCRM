<script setup lang="ts">
import { computed } from "vue";

import type {
  VisitHistoryListRecord,
} from "../../data/adminApi";

import "./HistoryMatrix.css";

const props = defineProps<{
  visits: VisitHistoryListRecord[];
  startDate: string;
  endDate: string;
}>();

const emit = defineEmits<{
  (
    event: "open-detail",
    detail: {
      date: string;
      staffKey: string;
      staffName: string;
      visits: VisitHistoryListRecord[];
    }
  ): void;
}>();

interface MatrixCount {
  sales: number;
  customer: number;
  visits: VisitHistoryListRecord[];
}

interface MatrixRow {
  key: string;
  name: string;
  days: Map<string, MatrixCount>;
  total: MatrixCount;
}

function emptyCount(): MatrixCount {
  return {
    sales: 0,
    customer: 0,
    visits: [],
  };
}

// ========================================
// 日付
// ========================================

function dateKey(
  value: string | null
): string {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts = new Intl.DateTimeFormat(
    "ja-JP",
    {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).formatToParts(date);

  const year = parts.find(
    (item) => item.type === "year"
  )?.value;

  const month = parts.find(
    (item) => item.type === "month"
  )?.value;

  const day = parts.find(
    (item) => item.type === "day"
  )?.value;

  return `${year}-${month}-${day}`;
}

const dates = computed(() => {
  const result: {
    key: string;
    label: string;
    weekday: string;
    dayOfWeek: number;
  }[] = [];

  if (
    !props.startDate ||
    !props.endDate ||
    props.startDate > props.endDate
  ) {
    return result;
  }

  const current = new Date(
    `${props.startDate}T00:00:00Z`
  );

  const end = new Date(
    `${props.endDate}T00:00:00Z`
  );

  const weekdays = [
    "日",
    "月",
    "火",
    "水",
    "木",
    "金",
    "土",
  ];

  while (current <= end) {
    const dayOfWeek =
      current.getUTCDay();

    result.push({
      key: current.toISOString().slice(0, 10),

      label:
        `${current.getUTCMonth() + 1}/${current.getUTCDate()}`,

      weekday:
        weekdays[dayOfWeek] ?? "",

      dayOfWeek,
    });

    current.setUTCDate(
      current.getUTCDate() + 1
    );
  }

  return result;
});

// ========================================
// 担当者別・日別集計
// ========================================

function addCount(
  count: MatrixCount,
  visit: VisitHistoryListRecord
): void {
  if (visit.history_type === "sales") {
    count.sales++;
  }

  if (visit.history_type === "customer") {
    count.customer++;
  }

  count.visits.push(visit);
}

const matrix = computed(() => {
  const rows = new Map<string, MatrixRow>();

  const dailyTotals =
    new Map<string, MatrixCount>();

  const grandTotal = emptyCount();

  for (const visit of props.visits) {
    const date = dateKey(visit.date);

    if (!date) {
      continue;
    }

    if (
      date < props.startDate ||
      date > props.endDate
    ) {
      continue;
    }

    const name =
      visit.user_name?.trim() || "";

    const staffKey = !name
      ? "unnamed"
      : visit.user_id !== null &&
        visit.user_id !== undefined
        ? `user:${visit.user_id}`
        : `name:${name}`;

    if (!rows.has(staffKey)) {
      rows.set(staffKey, {
        key: staffKey,
        name: name || "無記名",
        days: new Map(),
        total: emptyCount(),
      });
    }

    const row = rows.get(staffKey)!;

    if (!row.days.has(date)) {
      row.days.set(
        date,
        emptyCount()
      );
    }

    if (!dailyTotals.has(date)) {
      dailyTotals.set(
        date,
        emptyCount()
      );
    }

    addCount(
      row.days.get(date)!,
      visit
    );

    addCount(
      row.total,
      visit
    );

    addCount(
      dailyTotals.get(date)!,
      visit
    );

    addCount(
      grandTotal,
      visit
    );
  }

  const sortedRows =
    [...rows.values()].sort((a, b) => {
      if (a.key === "unnamed") {
        return 1;
      }

      if (b.key === "unnamed") {
        return -1;
      }

      return a.name.localeCompare(
        b.name,
        "ja"
      );
    });

  return {
    rows: sortedRows,
    dailyTotals,
    grandTotal,
  };
});

// ========================================
// 個別一覧を開く
// ========================================

function openDetail(
  row: MatrixRow,
  date: string
): void {
  const count = row.days.get(date);

  if (
    !count ||
    count.visits.length === 0
  ) {
    return;
  }

  emit("open-detail", {
    date,
    staffKey: row.key,
    staffName: row.name,
    visits: [...count.visits],
  });
}

function getCount(
  row: MatrixRow,
  date: string,
  type: "sales" | "customer"
): number {
  return row.days.get(date)?.[type] ?? 0;
}

function hasVisits(
  row: MatrixRow,
  date: string
): boolean {
  return (
    (row.days.get(date)?.visits.length ?? 0) > 0
  );
}
</script>

<template>
  <div class="history-matrix-wrap">

    <table class="history-matrix-table">

      <thead>
        <tr>

          <th class="history-matrix-staff-heading">
            担当者
          </th>

          <th
            v-for="date in dates"
            :key="date.key"
            :class="{
              'is-sunday': date.dayOfWeek === 0,
              'is-saturday': date.dayOfWeek === 6
            }"
          >
            <div>{{ date.label }}</div>

            <div class="history-matrix-weekday">
              {{ date.weekday }}
            </div>
          </th>

          <th class="history-matrix-total-heading">
            合計
          </th>

        </tr>
      </thead>

      <tbody>

        <template
          v-for="row in matrix.rows"
          :key="row.key"
        >

          <!-- セールス -->
          <tr class="history-matrix-sales">

            <th
              rowspan="2"
              class="history-matrix-staff"
            >
              {{ row.name }}
            </th>

            <td
              v-for="date in dates"
              :key="date.key"
              :class="{
                'is-zero':
                  getCount(row, date.key, 'sales') === 0
              }"
            >

              <button
                type="button"
                class="history-matrix-count"
                :disabled="!hasVisits(row, date.key)"
                :title="`${date.label} ${row.name} セールス`"
                @click="openDetail(row, date.key)"
              >
                {{ getCount(row, date.key, "sales") }}
              </button>

            </td>

            <td class="history-matrix-total">
              {{ row.total.sales }}
            </td>

          </tr>

          <!-- カスタマー -->
          <tr class="history-matrix-customer">

            <td
              v-for="date in dates"
              :key="date.key"
              :class="{
                'is-zero':
                  getCount(row, date.key, 'customer') === 0
              }"
            >

              <button
                type="button"
                class="history-matrix-count"
                :disabled="!hasVisits(row, date.key)"
                :title="`${date.label} ${row.name} カスタマー`"
                @click="openDetail(row, date.key)"
              >
                {{ getCount(row, date.key, "customer") }}
              </button>

            </td>

            <td class="history-matrix-total">
              {{ row.total.customer }}
            </td>

          </tr>

        </template>

        <tr v-if="matrix.rows.length === 0">
          <td
            :colspan="dates.length + 2"
            class="history-matrix-empty"
          >
            該当する履歴・対応はありません。
          </td>
        </tr>

      </tbody>

      <!-- 日別合計 -->
      <tfoot>

        <tr class="history-matrix-sales">

          <th
            rowspan="2"
            class="history-matrix-staff"
          >
            合計
          </th>

          <td
            v-for="date in dates"
            :key="date.key"
          >
            {{
              matrix.dailyTotals.get(date.key)?.sales ?? 0
            }}
          </td>

          <td class="history-matrix-total">
            {{ matrix.grandTotal.sales }}
          </td>

        </tr>

        <tr class="history-matrix-customer">

          <td
            v-for="date in dates"
            :key="date.key"
          >
            {{
              matrix.dailyTotals.get(date.key)?.customer ?? 0
            }}
          </td>

          <td class="history-matrix-total">
            {{ matrix.grandTotal.customer }}
          </td>

        </tr>

      </tfoot>

    </table>

  </div>
</template>
