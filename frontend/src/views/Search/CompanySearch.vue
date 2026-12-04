
<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebase";
import "./CompanySearch.css";

interface Company {
  id: string;
  name?: string;
  kana?: string;
  postal_code?: string;
  address1?: string;
  address2?: string;
  tel?: string;
  fax?: string;
  rep_name?: string;
  shitei_koujou?: string;
  ninshou_koujou?: string;
  shinkoukai?: string;
  group_name?: string;
  denwachou?: string;
  url?: string;
  rank?: string;
  software_id?: string | number;
  software_start_date?: string;
  software_years?: number;
  software_end_date?: string;
  b_software_id?: string | number;
  [key: string]: unknown;
}

const emit = defineEmits<{
  (event: "open-company", company: { id: string; name: string }): void;
}>();

const companies = ref<Company[]>([]);
const softwareNames = ref<Map<string, string>>(new Map());

const keyword = ref("");
const selectedCompanyIds = ref<string[]>([]);
const isLoading = ref(false);
const errorMessage = ref("");

const pageSize = ref(50);
const currentPage = ref(1);

const columns: { key: string; label: string }[] = [
  { key: "name", label: "会社名" },
  { key: "kana", label: "フリガナ" },
  { key: "postal_code", label: "郵便番号" },
  { key: "address1", label: "住所1" },
  { key: "address2", label: "住所2" },
  { key: "tel", label: "電話番号" },
  { key: "fax", label: "FAX" },
  { key: "rep_name", label: "代表者名" },
  { key: "shitei_koujou", label: "指定工場" },
  { key: "ninshou_koujou", label: "認証工場" },
  { key: "shinkoukai", label: "整備振興会" },
  { key: "group_name", label: "グループ" },
  { key: "denwachou", label: "電話帳" },
  { key: "url", label: "URL" },
  { key: "rank", label: "ランク" },
  { key: "software_id", label: "ソフトID" },
  { key: "software_start_date", label: "ソフト開始日" },
  { key: "software_years", label: "ソフト年数" },
  { key: "software_end_date", label: "ソフト終了日" },
  { key: "b_software_id", label: "BソフトID" },
];

function padNumber(value: number): string {
  return String(value).padStart(2, "0");
}

function formatPostalCode(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "－";
  }

  const postalCode = String(value).trim();

  // 既にハイフンがある場合はそのまま
  if (postalCode.includes("-")) {
    return postalCode;
  }

  // ハイフンなしの7桁を3桁-4桁に変換
  if (/^\d{7}$/.test(postalCode)) {
    return `${postalCode.slice(0, 3)}-${postalCode.slice(3)}`;
  }

  return postalCode;
}

function formatDate(value: unknown, showDay: boolean): string {
  if (value === null || value === undefined || value === "") {
    return "－";
  }

  let date: Date;

  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "object") {
    const item = value as Record<string, unknown>;

    if (typeof item.toDate === "function") {
      date = (item.toDate as () => Date)();
    } else {
      const seconds =
        typeof item._seconds === "number"
          ? item._seconds
          : typeof item.seconds === "number"
            ? item.seconds
            : null;

      if (seconds === null) {
        return "－";
      }

      date = new Date(seconds * 1000);
    }
  } else if (typeof value === "string") {
    const trimmed = value.trim();

    if (!trimmed) {
      return "－";
    }

    const yearMonth = trimmed.match(/^(\d{4})[-/](\d{1,2})$/);

    if (yearMonth) {
      return `${yearMonth[1]}/${padNumber(Number(yearMonth[2]))}`;
    }

    const yearMonthDay = trimmed.match(
      /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/,
    );

    if (yearMonthDay) {
      const result =
        `${yearMonthDay[1]}/${padNumber(Number(yearMonthDay[2]))}`;

      return showDay
        ? `${result}/${padNumber(Number(yearMonthDay[3]))}`
        : result;
    }

    date = new Date(trimmed);
  } else {
    return "－";
  }

  if (Number.isNaN(date.getTime())) {
    return "－";
  }

  const year = date.getFullYear();
  const month = padNumber(date.getMonth() + 1);

  if (!showDay) {
    return `${year}/${month}`;
  }

  return `${year}/${month}/${padNumber(date.getDate())}`;
}

function formatCell(value: unknown, key: string): string {
  if (value === null || value === undefined || value === "") {
    return "－";
  }

  if (key === "postal_code") {
    return formatPostalCode(value);
  }

  if (key === "software_id" || key === "b_software_id") {
    return softwareNames.value.get(String(value)) ?? "－";
  }

  if (
    key === "software_start_date" ||
    key === "software_end_date"
  ) {
    return formatDate(value, false);
  }

  if (value instanceof Date) {
    return value.toLocaleString("ja-JP");
  }

  if (typeof value === "object") {
    const item = value as Record<string, unknown>;

    if (typeof item.toDate === "function") {
      return (item.toDate as () => Date)().toLocaleString("ja-JP");
    }

    return JSON.stringify(value) ?? "－";
  }

  return String(value);
}

const filteredCompanies = computed(() => {
  const searchWord = keyword.value.trim().toLocaleLowerCase();

  if (!searchWord) {
    return companies.value;
  }

  return companies.value.filter((company) =>
    columns.some((column) => {
      const value = formatCell(company[column.key], column.key);
      return value.toLocaleLowerCase().includes(searchWord);
    }),
  );
});

const totalPages = computed(() =>
  Math.max(1, Math.ceil(filteredCompanies.value.length / pageSize.value)),
);

const paginatedCompanies = computed(() => {
  const startIndex = (currentPage.value - 1) * pageSize.value;

  return filteredCompanies.value.slice(
    startIndex,
    startIndex + pageSize.value,
  );
});

const displayStart = computed(() =>
  filteredCompanies.value.length === 0
    ? 0
    : (currentPage.value - 1) * pageSize.value + 1,
);

const displayEnd = computed(() =>
  Math.min(
    currentPage.value * pageSize.value,
    filteredCompanies.value.length,
  ),
);

const allFilteredSelected = computed({
  get: () =>
    paginatedCompanies.value.length > 0 &&
    paginatedCompanies.value.every((company) =>
      selectedCompanyIds.value.includes(company.id),
    ),

  set: (checked: boolean) => {
    const visibleIds = paginatedCompanies.value.map(
      (company) => company.id,
    );

    if (checked) {
      selectedCompanyIds.value = [
        ...new Set([...selectedCompanyIds.value, ...visibleIds]),
      ];
    } else {
      selectedCompanyIds.value = selectedCompanyIds.value.filter(
        (id) => !visibleIds.includes(id),
      );
    }
  },
});

watch(keyword, () => {
  currentPage.value = 1;
});

watch(pageSize, () => {
  currentPage.value = 1;
});

function changePageSize(): void {
  const value = Number(pageSize.value);

  if (!Number.isFinite(value) || value < 1) {
    pageSize.value = 50;
    return;
  }

  pageSize.value = Math.floor(value);
}

function previousPage(): void {
  if (currentPage.value > 1) {
    currentPage.value--;
  }
}

function nextPage(): void {
  if (currentPage.value < totalPages.value) {
    currentPage.value++;
  }
}

function openCompany(company: Company): void {
  emit("open-company", {
    id: company.id,
    name: company.name ?? "会社名未設定",
  });
}

async function loadCompanies(): Promise<void> {
  isLoading.value = true;
  errorMessage.value = "";

  try {
    const [companySnapshot, softwareSnapshot] = await Promise.all([
      getDocs(collection(db, "companies")),
      getDocs(collection(db, "software")),
    ]);

    const names = new Map<string, string>();

    softwareSnapshot.docs.forEach((document) => {
      const data = document.data();
      const nameShort = data.name_short;

      if (
        nameShort !== null &&
        nameShort !== undefined &&
        String(nameShort).trim() !== ""
      ) {
        names.set(document.id, String(nameShort));
      }
    });

    softwareNames.value = names;

    companies.value = companySnapshot.docs
      .map((document) => ({
        ...document.data(),
        id: document.id,
      }) as Company)
      .filter((company) =>
        company.deleted_at === null ||
        company.deleted_at === undefined ||
        company.deleted_at === "",
      )
      .sort((a, b) =>
        String(a.name ?? "").localeCompare(
          String(b.name ?? ""),
          "ja",
        ),
      );

    selectedCompanyIds.value = [];
    currentPage.value = 1;
  } catch (error) {
    console.error("会社一覧取得エラー:", error);
    errorMessage.value = "会社一覧を取得できませんでした。";
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  loadCompanies();
});
</script>

<template>
  <main class="company-search">
    <div class="company-search-toolbar">
      <div class="company-search-controls">
        <input
          v-model="keyword"
          type="search"
          class="company-search-input"
          placeholder="会社情報を検索"
        />
      </div>

      <div class="company-search-pagination">
        <div class="company-search-page-size">
          <label for="company-page-size">表示件数</label>
          <input
            id="company-page-size"
            v-model.number="pageSize"
            type="number"
            min="1"
            step="1"
            @change="changePageSize"
          />
          <span>件</span>
        </div>

        <div class="company-search-page-buttons">
          <button
            type="button"
            :disabled="currentPage <= 1"
            @click="previousPage"
          >
            前へ
          </button>

          <span>
            {{ currentPage }} / {{ totalPages }}
          </span>

          <button
            type="button"
            :disabled="currentPage >= totalPages"
            @click="nextPage"
          >
            次へ
          </button>
        </div>

        <div class="company-search-result-info">
          {{ displayStart.toLocaleString() }}～
          {{ displayEnd.toLocaleString() }}件 /
          全 {{ filteredCompanies.length.toLocaleString() }}件
        </div>

        <span class="company-search-selected">
          選択中：{{ selectedCompanyIds.length }}社
        </span>
      </div>
    </div>

    <div v-if="isLoading" class="company-search-message">
      会社情報を読み込んでいます...
    </div>

    <div v-else-if="errorMessage" class="company-search-error">
      {{ errorMessage }}
    </div>

    <div v-else class="company-search-table-wrapper">
      <table class="company-search-table">
        <thead>
          <tr>
            <th class="company-search-checkbox-column">
              <input
                v-model="allFilteredSelected"
                type="checkbox"
                aria-label="このページの会社をすべて選択"
                :disabled="paginatedCompanies.length === 0"
              />
            </th>

            <th
              v-for="column in columns"
              :key="column.key"
            >
              {{ column.label }}
            </th>
          </tr>
        </thead>

        <tbody>
          <tr
            v-for="company in paginatedCompanies"
            :key="company.id"
            @dblclick.stop="openCompany(company)"
          >
            <td
              class="company-search-checkbox-column"
              @dblclick.stop
            >
              <input
                v-model="selectedCompanyIds"
                type="checkbox"
                :value="company.id"
                :aria-label="`${company.name ?? '会社'}を選択`"
                @dblclick.stop
              />
            </td>

            <td
              v-for="column in columns"
              :key="column.key"
              :title="formatCell(company[column.key], column.key)"
            >
              {{ formatCell(company[column.key], column.key) }}
            </td>
          </tr>

          <tr v-if="paginatedCompanies.length === 0">
            <td
              :colspan="columns.length + 1"
              class="company-search-empty"
            >
              該当する会社がありません。
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </main>
</template>
