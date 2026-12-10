<script setup lang="ts">
import {
  computed,
  ref,
  watch,
} from "vue";

import {
  ChevronLeft,
  CalendarDays,
  Search,
  RefreshCw,
  X,
  Lock,
} from "@lucide/vue";

import {
  getVisitHistoryList,
  type VisitHistoryListRecord,
  type VisitHistoryListStaff,
} from "../../data/adminApi";

import HistoryTable from "./HistoryTable.vue";
import HistoryMatrix from "./HistoryMatrix.vue";

import "./HistoryList.css";

const props = defineProps<{
  userId: string | number;
  userName: string;
  branch: string;
  active: boolean;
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

// ========================================
// 日付管理
// ========================================

function today(): string {
  const parts = new Intl.DateTimeFormat(
    "ja-JP",
    {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).formatToParts(new Date());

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

function monthRange(
  year: number,
  month: number
): {
  start: string;
  end: string;
} {
  const first = new Date(
    Date.UTC(year, month - 1, 1)
  );

  const last = new Date(
    Date.UTC(year, month, 0)
  );

  return {
    start: first.toISOString().slice(0, 10),
    end: last.toISOString().slice(0, 10),
  };
}

function currentMonthRange() {
  const [year, month] = today()
    .split("-")
    .map(Number);

  return monthRange(year!, month!);
}

const initialRange = currentMonthRange();

const startDate = ref(initialRange.start);
const endDate = ref(initialRange.end);

function previousMonth(): void {
  const [year, month] = (
    startDate.value || today()
  )
    .split("-")
    .map(Number);

  const range = monthRange(
    year!,
    month! - 1
  );

  startDate.value = range.start;
  endDate.value = range.end;
}

function currentMonth(): void {
  const range = currentMonthRange();

  startDate.value = range.start;
  endDate.value = range.end;
}

function shortDate(
  date: string
): string {
  const parts = date.split("-");

  return `${Number(parts[1])}/${Number(parts[2])}`;
}

// ========================================
// タブ管理
// ========================================

interface DetailTab {
  id: string;
  title: string;
  date: string;
  staffKey: string;
  staffName: string;
  visits: VisitHistoryListRecord[];
}

const activeTab = ref("list");

const detailTabs = ref<DetailTab[]>([]);

const isMainTab = computed(() => {
  return (
    activeTab.value === "list" ||
    activeTab.value === "matrix"
  );
});

function openDetailTab(
  detail: {
    date: string;
    staffKey: string;
    staffName: string;
    visits: VisitHistoryListRecord[];
  }
): void {
  const id =
    `detail:${detail.date}:${detail.staffKey}`;

  const existing = detailTabs.value.find(
    (tab) => tab.id === id
  );

  if (existing) {
    activeTab.value = existing.id;
    return;
  }

  detailTabs.value.push({
    id,

    title:
      `${shortDate(detail.date)} ${detail.staffName}`,

    date: detail.date,
    staffKey: detail.staffKey,
    staffName: detail.staffName,

    visits: detail.visits.map(
      (item) => ({ ...item })
    ),
  });

  activeTab.value = id;
}

function closeDetailTab(
  id: string
): void {
  const index = detailTabs.value.findIndex(
    (tab) => tab.id === id
  );

  if (index < 0) {
    return;
  }

  const wasActive =
    activeTab.value === id;

  detailTabs.value.splice(index, 1);

  if (!wasActive) {
    return;
  }

  const next =
    detailTabs.value[index] ??
    detailTabs.value[index - 1];

  activeTab.value =
    next?.id ?? "matrix";
}

function openCompany(
  company: {
    id: string;
    name: string;
  }
): void {
  emit("open-company", company);
}

// ========================================
// 検索条件
// ========================================

const selectedBranch = ref(
  props.branch ?? ""
);

const selectedUserId = ref(
  String(props.userId ?? "")
);

const keyword = ref("");

// ========================================
// 一覧データ
// ========================================

const visits = ref<
  VisitHistoryListRecord[]
>([]);

const staff = ref<
  VisitHistoryListStaff[]
>([]);

const loading = ref(false);
const errorMessage = ref("");

const tableVersion = ref(0);

let requestVersion = 0;

// ========================================
// 営業所・担当者一覧
// ========================================

const branchOptions = computed(() => {
  const values = [
    props.branch,

    ...staff.value.map(
      (item) => item.branch ?? ""
    ),

    ...visits.value.map(
      (item) => item.branch ?? ""
    ),
  ]
    .map((value) => value?.trim() ?? "")
    .filter(Boolean);

  return [...new Set(values)].sort(
    (a, b) => a.localeCompare(b, "ja")
  );
});

const staffOptions = computed(() => {
  const options = new Map<
    string,
    {
      id: string;
      name: string;
      branch: string;
    }
  >();

  for (const item of staff.value) {
    const id = String(item.id);

    options.set(id, {
      id,

      name:
        item.name_short?.trim() ||
        item.name,

      branch: item.branch ?? "",
    });
  }

  for (const item of visits.value) {
    if (item.user_id === null) {
      continue;
    }

    const id = String(item.user_id);

    if (!options.has(id)) {
      options.set(id, {
        id,
        name: item.user_name || id,
        branch: item.branch ?? "",
      });
    }
  }

  const currentId = String(
    props.userId ?? ""
  );

  if (
    currentId &&
    !options.has(currentId)
  ) {
    options.set(currentId, {
      id: currentId,
      name: props.userName,
      branch: props.branch ?? "",
    });
  }

  return [...options.values()]
    .filter(
      (item) =>
        !selectedBranch.value ||
        item.branch === selectedBranch.value
    )
    .sort(
      (a, b) =>
        a.name.localeCompare(
          b.name,
          "ja"
        )
    );
});

function changeBranch(): void {
  const exists = staffOptions.value.some(
    (item) =>
      item.id === selectedUserId.value
  );

  if (!exists) {
    selectedUserId.value = "";
  }

  tableVersion.value++;
}

// ========================================
// 文字列検索
// ========================================

function normalizeText(
  value: string | null | undefined
): string {
  return (value ?? "")
    .normalize("NFKC")
    .toLowerCase();
}

const filteredVisits = computed(() => {
  const words = normalizeText(
    keyword.value
  )
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return visits.value.filter((item) => {
    if (
      selectedBranch.value &&
      (item.branch ?? "") !==
        selectedBranch.value
    ) {
      return false;
    }

    if (
      selectedUserId.value &&
      String(item.user_id ?? "") !==
        selectedUserId.value
    ) {
      return false;
    }

    const text = normalizeText(
      `${item.title ?? ""} ${item.content ?? ""}`
    );

    return words.every(
      (word) => text.includes(word)
    );
  });
});

// ========================================
// 履歴一覧取得
// ========================================

async function loadHistory(): Promise<void> {
  const version = ++requestVersion;

  errorMessage.value = "";
  tableVersion.value++;

  if (
    !startDate.value ||
    !endDate.value ||
    startDate.value > endDate.value
  ) {
    visits.value = [];
    loading.value = false;

    errorMessage.value =
      "検索期間を正しく指定してください。";

    return;
  }

  loading.value = true;

  try {
    const result =
      await getVisitHistoryList(
        startDate.value,
        endDate.value
      );

    if (version !== requestVersion) {
      return;
    }

    visits.value = result.visits;
    staff.value = result.staff;

  } catch (error) {
    if (version !== requestVersion) {
      return;
    }

    visits.value = [];

    errorMessage.value =
      error instanceof Error
        ? error.message
        : "履歴・対応一覧を取得できませんでした。";

  } finally {
    if (version === requestVersion) {
      loading.value = false;
    }
  }
}

watch(
  [
    () => props.active,
    startDate,
    endDate,
  ],
  ([active]) => {
    if (active) {
      void loadHistory();
    }
  },
  {
    immediate: true,
  }
);

watch(
  () => props.userId,
  () => {
    selectedBranch.value =
      props.branch ?? "";

    selectedUserId.value =
      String(props.userId ?? "");

    keyword.value = "";

    detailTabs.value = [];
    activeTab.value = "list";

    currentMonth();

    if (props.active) {
      void loadHistory();
    }
  }
);
</script>

<template>
  <section class="history-list">

    <!-- ===================================
         タブ
    ==================================== -->

    <div class="history-list-tabs">

      <button
        type="button"
        class="history-list-tab"
        :class="{
          'is-active': activeTab === 'list'
        }"
        @click="activeTab = 'list'"
      >
        履歴・対応一覧
      </button>

      <button
        type="button"
        class="history-list-tab"
        :class="{
          'is-active': activeTab === 'matrix'
        }"
        @click="activeTab = 'matrix'"
      >
        対応表
      </button>

      <div
        v-for="tab in detailTabs"
        :key="tab.id"
        class="history-list-tab history-list-detail-tab"
        :class="{
          'is-active': activeTab === tab.id
        }"
      >

        <button
          type="button"
          class="history-list-tab-title"
          :title="`${tab.date} ${tab.staffName}`"
          @click="activeTab = tab.id"
        >
          {{ tab.title }}
        </button>

        <button
          type="button"
          class="history-list-tab-close"
          :aria-label="`${tab.title}を閉じる`"
          @click.stop="closeDetailTab(tab.id)"
        >
          <X :size="16" />
        </button>

      </div>

    </div>

    <!-- ===================================
         固定タブ共通検索条件
    ==================================== -->

    <div
      v-show="isMainTab"
      class="history-list-toolbar"
    >

      <div class="history-list-month-buttons">

        <button
          type="button"
          class="history-list-button"
          @click="previousMonth"
        >
          <ChevronLeft :size="18" />
          前月
        </button>

        <button
          type="button"
          class="history-list-button"
          @click="currentMonth"
        >
          <CalendarDays :size="18" />
          当月
        </button>

      </div>

      <div class="history-list-period">

        <label>期間</label>

        <input
          v-model="startDate"
          type="date"
          aria-label="開始日"
        />

        <span>～</span>

        <input
          v-model="endDate"
          type="date"
          aria-label="終了日"
        />

      </div>

      <div class="history-list-filter">

        <label for="history-branch">
          営業所
        </label>

        <select
          id="history-branch"
          v-model="selectedBranch"
          @change="changeBranch"
        >
          <option value="">
            すべて
          </option>

          <option
            v-for="branch in branchOptions"
            :key="branch"
            :value="branch"
          >
            {{ branch }}
          </option>

        </select>

      </div>

      <div class="history-list-filter">

        <label for="history-staff">
          担当者
        </label>

        <select
          id="history-staff"
          v-model="selectedUserId"
        >
          <option value="">
            すべて
          </option>

          <option
            v-for="item in staffOptions"
            :key="item.id"
            :value="item.id"
          >
            {{ item.name }}
          </option>

        </select>

      </div>

      <div class="history-list-search">

        <Search
          :size="19"
          aria-hidden="true"
        />

        <input
          v-model="keyword"
          type="search"
          placeholder="タイトル・内容から検索"
          aria-label="タイトル・内容から検索"
        />

      </div>

      <button
        type="button"
        class="history-list-button"
        title="再読み込み"
        :disabled="loading"
        @click="loadHistory"
      >
        <RefreshCw :size="18" />
      </button>

      <div class="history-list-count">
        {{
          filteredVisits.length.toLocaleString(
            "ja-JP"
          )
        }} 件
      </div>

    </div>

    <!-- ===================================
         固定タブ表示領域
    ==================================== -->

    <div
      v-show="isMainTab"
      class="history-list-panel"
    >

      <div
        v-if="loading"
        class="history-list-message"
      >
        履歴・対応一覧を読み込んでいます...
      </div>

      <div
        v-else-if="errorMessage"
        class="history-list-error"
      >
        {{ errorMessage }}
      </div>

      <template v-else>

        <!-- 通常一覧 -->
        <HistoryTable
          v-show="activeTab === 'list'"
          :key="tableVersion"
          :visits="filteredVisits"
          @open-company="openCompany"
        />

        <!-- 対応表 -->
        <HistoryMatrix
          v-show="activeTab === 'matrix'"
          :visits="filteredVisits"
          :start-date="startDate"
          :end-date="endDate"
          @open-detail="openDetailTab"
        />

      </template>

    </div>

    <!-- ===================================
         個別一覧タブ
    ==================================== -->

    <div
      v-for="tab in detailTabs"
      v-show="activeTab === tab.id"
      :key="tab.id"
      class="history-list-panel history-list-detail-panel"
    >

      <div class="history-list-fixed-toolbar">

        <div class="history-list-fixed-field">

          <label>日付</label>

          <div class="history-list-fixed-value">
            {{ tab.date.replace(/-/g, "/") }}
            <Lock :size="15" />
          </div>

        </div>

        <div class="history-list-fixed-field">

          <label>担当者</label>

          <div class="history-list-fixed-value">
            {{ tab.staffName }}
            <Lock :size="15" />
          </div>

        </div>

        <div class="history-list-count">
          {{
            tab.visits.length.toLocaleString("ja-JP")
          }} 件
        </div>

      </div>

      <HistoryTable
        :visits="tab.visits"
        @open-company="openCompany"
      />

    </div>

  </section>
</template>
