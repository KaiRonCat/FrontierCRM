<script setup lang="ts">
import { ref } from "vue";

import {
  ChevronDown,
  ChevronRight,
} from "@lucide/vue";

import type {
  VisitHistoryListRecord,
} from "../../data/adminApi";

defineProps<{
  visits: VisitHistoryListRecord[];
}>();

const emit = defineEmits<{
  (
    event: "open-company",
    company: {
      id: string;
      name: string;
    }
  ): void;
}>();

const expandedIds = ref<Set<string>>(
  new Set()
);

function formatDate(
  value: string | null
): string {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat(
    "ja-JP",
    {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).format(date);
}

function historyClass(
  item: VisitHistoryListRecord
): string {
  if (item.history_type === "customer") {
    return "is-customer";
  }

  if (item.history_type === "sales") {
    return "is-sales";
  }

  return "";
}

function isExpanded(
  id: string | number
): boolean {
  return expandedIds.value.has(
    String(id)
  );
}

function toggleExpanded(
  id: string | number
): void {
  const key = String(id);

  if (expandedIds.value.has(key)) {
    expandedIds.value.delete(key);
  } else {
    expandedIds.value.add(key);
  }
}

function openCompany(
  item: VisitHistoryListRecord
): void {
  emit("open-company", {
    id: String(item.company_id),
    name:
      item.company_name ||
      "会社名未設定",
  });
}
</script>

<template>
  <div class="history-list-table-wrap">

    <table class="history-list-table">

      <colgroup>
        <col class="history-list-col-date" />
        <col class="history-list-col-company" />
        <col class="history-list-col-title" />
        <col class="history-list-col-content" />
        <col class="history-list-col-category" />
        <col class="history-list-col-staff" />
      </colgroup>

      <thead>
        <tr>
          <th>日付</th>
          <th>会社名</th>
          <th>タイトル</th>
          <th>内容</th>
          <th>カテゴリー</th>
          <th>担当者</th>
        </tr>
      </thead>

      <tbody>

        <template
          v-for="item in visits"
          :key="item.id"
        >

          <tr
            class="history-list-record"
            :class="[
              historyClass(item),
              {
                'is-expanded': isExpanded(item.id)
              }
            ]"
            tabindex="0"
            :aria-expanded="isExpanded(item.id)"
            @click="toggleExpanded(item.id)"
            @dblclick="openCompany(item)"
            @keydown.enter.prevent="
              toggleExpanded(item.id)
            "
          >

            <td>
              <div class="history-list-date-cell">

                <ChevronDown
                  v-if="isExpanded(item.id)"
                  :size="16"
                />

                <ChevronRight
                  v-else
                  :size="16"
                />

                <span>
                  {{ formatDate(item.date) }}
                </span>

              </div>
            </td>

            <td>
              <div class="history-list-ellipsis">
                {{ item.company_name }}
              </div>
            </td>

            <td>
              <div class="history-list-ellipsis">
                {{ item.title || "" }}
              </div>
            </td>

            <td>
              <div class="history-list-ellipsis">
                {{ item.content || "" }}
              </div>
            </td>

            <td>
              <div class="history-list-ellipsis">
                {{ item.category || "" }}
              </div>
            </td>

            <td>
              <div class="history-list-ellipsis">
                {{ item.user_name?.trim() || "無記名" }}
              </div>
            </td>

          </tr>

          <tr
            v-if="isExpanded(item.id)"
            class="history-list-expanded-row"
            :class="historyClass(item)"
          >

            <td class="history-list-detail-label">
              内容
            </td>

            <td
              colspan="5"
              class="history-list-detail-body"
            >{{ item.content || "内容はありません。" }}</td>

          </tr>

        </template>

        <tr v-if="visits.length === 0">
          <td
            colspan="6"
            class="history-list-empty"
          >
            該当する履歴・対応はありません。
          </td>
        </tr>

      </tbody>

    </table>

  </div>
</template>
