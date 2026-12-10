<script setup lang="ts">
import {
  computed,
  onMounted,
  reactive,
  ref,
} from "vue";

import {
  getOfficeNotices,
  updateOfficeNotice,
  getDealerMaster,
} from "../../data/adminApi";

import "./Notices.css";

const props = defineProps<{
  branch: string;
}>();

interface Notice {
  id: string;
  text: string;
  office: string;
}

interface OfficeNoticesResponse {
  notices: {
    id: string | number;
    text?: string | null;
    office?: string | null;
  }[];
}

interface DealerMasterItem {
  id: string;
  name: string;
  sort_no: number;
  is_internal: boolean;
}

const SALES_OFFICE = "営業全体";

const allNotices = ref<Notice[]>([]);
const dealerMaster = ref<DealerMasterItem[]>([]);

const loading = ref(true);
const errorMessage = ref("");

const noticeDrafts = reactive<Record<string, string>>({});
const noticeSaving = reactive<Record<string, boolean>>({});
const noticeErrors = reactive<Record<string, string>>({});

function normalizeOfficeName(
  name: string
): string {
  return name.trim().replace(/^\d{2}\s*/, "");
}

function getDefaultOffice(
  branch: string
): string {
  const office = normalizeOfficeName(branch);

  return office === "本社"
    ? "熊本営業所"
    : office;
}

const selectedOffice = ref(
  getDefaultOffice(props.branch)
);

const officeOptions = computed(() =>
  [
    ...new Set(
      dealerMaster.value
        .filter(
          (dealer) => dealer.is_internal === true
        )
        .sort(
          (a, b) => a.sort_no - b.sort_no
        )
        .map(
          (dealer) =>
            normalizeOfficeName(dealer.name)
        )
        .filter(
          (office) =>
            office !== "本社" &&
            office !== SALES_OFFICE &&
            office !== ""
        )
    ),
  ]
);

const salesNotices = computed(() =>
  allNotices.value.filter(
    (notice) =>
      normalizeOfficeName(notice.office) ===
      SALES_OFFICE
  )
);

const officeNotices = computed(() =>
  allNotices.value.filter(
    (notice) =>
      normalizeOfficeName(notice.office) ===
      selectedOffice.value
  )
);

const noticePanels = computed(() => [
  {
    id: "sales",
    title: "営業連絡事項",
    notices: salesNotices.value,
  },
  {
    id: "office",
    title: "営業所別連絡事項",
    notices: officeNotices.value,
  },
]);

function hasUnsavedChanges(
  notices: Notice[]
): boolean {
  return notices.some(
    (notice) =>
      (noticeDrafts[notice.id] ?? notice.text) !==
      notice.text
  );
}

function isSaving(
  notices: Notice[]
): boolean {
  return notices.some(
    (notice) => noticeSaving[notice.id]
  );
}

function cancelNoticeEdits(
  notices: Notice[]
): void {
  notices.forEach((notice) => {
    noticeDrafts[notice.id] = notice.text;
    noticeErrors[notice.id] = "";
  });
}

function changeOffice(
  event: Event
): void {
  const target = event.target;

  if (!(target instanceof HTMLSelectElement)) {
    return;
  }

  const nextOffice = target.value;

  if (nextOffice === selectedOffice.value) {
    return;
  }

  if (
    isSaving(officeNotices.value)
  ) {
    target.value = selectedOffice.value;
    return;
  }

  if (
    hasUnsavedChanges(officeNotices.value) &&
    !window.confirm(
      "保存していない編集内容があります。変更を破棄しますか？"
    )
  ) {
    target.value = selectedOffice.value;
    return;
  }

  cancelNoticeEdits(officeNotices.value);

  selectedOffice.value = nextOffice;
}

async function saveNotice(
  notice: Notice
): Promise<void> {
  if (noticeSaving[notice.id]) {
    return;
  }

  const text =
    (noticeDrafts[notice.id] ?? "").trim();

  if (!text) {
    noticeErrors[notice.id] =
      "メモを入力してください。";
    return;
  }

  noticeSaving[notice.id] = true;
  noticeErrors[notice.id] = "";

  try {
    await updateOfficeNotice<{
      success: boolean;
    }>(
      notice.id,
      text
    );

    notice.text = text;
    noticeDrafts[notice.id] = text;

  } catch (error) {
    console.error(
      "連絡事項保存エラー:",
      error
    );

    noticeErrors[notice.id] =
      "連絡事項を保存できませんでした。";

  } finally {
    noticeSaving[notice.id] = false;
  }
}

async function saveNotices(
  notices: Notice[]
): Promise<void> {
  await Promise.all(
    notices
      .filter(
        (notice) =>
          noticeDrafts[notice.id] !== notice.text
      )
      .map(
        (notice) => saveNotice(notice)
      )
  );
}

async function loadNotices(): Promise<void> {
  loading.value = true;
  errorMessage.value = "";

  try {
    const [response, dealers] =
      await Promise.all([
        getOfficeNotices<OfficeNoticesResponse>(),
        getDealerMaster<DealerMasterItem[]>(),
      ]);

    dealerMaster.value = dealers;

    allNotices.value =
      response.notices.map((item) => {
        const notice: Notice = {
          id: String(item.id),

          text:
            typeof item.text === "string"
              ? item.text
              : "",

          office:
            typeof item.office === "string"
              ? item.office
              : "",
        };

        noticeDrafts[notice.id] = notice.text;

        return notice;
      });

    if (
      !officeOptions.value.includes(
        selectedOffice.value
      )
    ) {
      selectedOffice.value =
        officeOptions.value[0] ?? "";
    }

  } catch (error) {
    console.error(
      "連絡事項読み込みエラー:",
      error
    );

    errorMessage.value =
      "連絡事項を読み込めませんでした。";

  } finally {
    loading.value = false;
  }
}

onMounted(loadNotices);
</script>

<template>
  <main class="notices-page">

    <div
      v-if="loading"
      class="notices-page-message"
    >
      読み込み中...
    </div>

    <div
      v-else-if="errorMessage"
      class="notices-page-error"
    >
      {{ errorMessage }}
    </div>

    <div
      v-else
      class="notices-page-panels"
    >
      <section
        v-for="panel in noticePanels"
        :key="panel.id"
        class="notices-page-panel"
        :class="`notices-page-panel-${panel.id}`"
      >
        <!-- タイトル -->
        <header class="notices-page-panel-header">
          <h2>{{ panel.title }}</h2>
        </header>

        <!-- 上部操作欄 -->
        <div class="notices-page-actions">

          <select
            v-if="panel.id === 'office'"
            class="notices-page-office-select"
            :value="selectedOffice"
            :disabled="isSaving(panel.notices)"
            aria-label="営業所を選択"
            @change="changeOffice"
          >
            <option
              v-for="office in officeOptions"
              :key="office"
              :value="office"
            >
              {{ office }}
            </option>
          </select>

          <div class="notices-page-action-spacer" />

          <button
            type="button"
            class="notices-page-save"
            :disabled="
              isSaving(panel.notices) ||
              !hasUnsavedChanges(panel.notices)
            "
            @click="saveNotices(panel.notices)"
          >
            {{
              isSaving(panel.notices)
                ? "保存中..."
                : "保存"
            }}
          </button>

          <button
            type="button"
            class="notices-page-cancel"
            :disabled="
              isSaving(panel.notices) ||
              !hasUnsavedChanges(panel.notices)
            "
            @click="cancelNoticeEdits(panel.notices)"
          >
            キャンセル
          </button>

        </div>

        <!-- 連絡事項編集欄 -->
        <div class="notices-page-editor">

          <article
            v-for="notice in panel.notices"
            :key="notice.id"
            class="notices-page-editor-item"
          >
            <textarea
              v-model="noticeDrafts[notice.id]"
              :aria-label="panel.title"
              :disabled="noticeSaving[notice.id]"
              spellcheck="false"
            />

            <p
              v-if="noticeErrors[notice.id]"
              class="notices-page-error"
            >
              {{ noticeErrors[notice.id] }}
            </p>
          </article>

          <div
            v-if="panel.notices.length === 0"
            class="notices-page-message"
          >
            連絡事項はありません。
          </div>

        </div>
      </section>
    </div>

  </main>
</template>
