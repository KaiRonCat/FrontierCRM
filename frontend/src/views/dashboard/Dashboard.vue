
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../../firebase";
import WidgetBoard from "../../components/common/WidgetBoard.vue";
import WidgetSettings from "../../components/common/WidgetSettings.vue";
import IframeSettings from "../../components/common/IframeSettings.vue";
import type { DashboardWidget } from "../../components/common/WidgetTypes";
import "./Dashboard.css";

interface Props {
  userId: string;
  userName: string;
  branch: string;
}

interface Notice {
  id: string;
  text: string;
  office: string;
}

const props = defineProps<Props>();

const SALES_OFFICE = "04 営業全体";
const LEGACY_SALES_OFFICE = "営業全体";

const allNotices = ref<Notice[]>([]);

const salesNotices = computed(() =>
  allNotices.value.filter(
    (notice) =>
      notice.office === SALES_OFFICE ||
      notice.office === LEGACY_SALES_OFFICE,
  ),
);

const officeOptions = computed(() =>
  [...new Set(
    allNotices.value
      .map((notice) => notice.office)
      .filter(
        (office) =>
          office !== SALES_OFFICE &&
          office !== LEGACY_SALES_OFFICE &&
          office !== "",
      ),
  )].sort((a, b) => a.localeCompare(b, "ja")),
);

const selectedOffice = ref(props.branch);

const officeNotices = computed(() =>
  allNotices.value.filter(
    (notice) => notice.office === selectedOffice.value,
  ),
);

const widgets = ref<DashboardWidget[]>([]);
const loading = ref(true);
const errorMessage = ref("");
const device = ref<"pc" | "mobile">("pc");
const settingsDocId = ref<string | null>(null);

const selectedWidget = ref<DashboardWidget | null>(null);
const selectedIframe = ref<DashboardWidget | null>(null);
const showWidgetSettings = ref(false);
const showIframeSettings = ref(false);

const noticeDrafts = reactive<Record<string, string>>({});
const noticeSaving = reactive<Record<string, boolean>>({});
const noticeErrors = reactive<Record<string, string>>({});

let saveTimer: ReturnType<typeof setTimeout> | undefined;

function removeUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => removeUndefined(item)) as T;
  }

  if (value && typeof value === "object" && !(value instanceof Date)) {
    const result: Record<string, unknown> = {};

    for (const [key, item] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (item !== undefined) {
        result[key] = removeUndefined(item);
      }
    }

    return result as T;
  }

  return value;
}

function createWidgetId(): string {
  return doc(collection(db, "user_settings")).id;
}

function defaultWidgets(): DashboardWidget[] {
  return [
    {
      id: "office-notices",
      type: "notice",
      title: "営業所別連絡事項",
      displayMode: "thumbnail",
      x: 0,
      y: 0,
      width: 460,
      height: 280,
      order: 0,
      visible: true,
      pinned: true,
      color: "#3977d5",
      office: props.branch,
    },
    {
      id: "sales-notices",
      type: "notice",
      title: "営業連絡事項",
      displayMode: "thumbnail",
      x: 480,
      y: 0,
      width: 460,
      height: 280,
      order: 1,
      visible: true,
      pinned: true,
      color: "#258b65",
      office: SALES_OFFICE,
    },
  ];
}

function normalizeWidget(
  value: unknown,
  fallback: DashboardWidget,
): DashboardWidget {
  const saved =
    value && typeof value === "object"
      ? (value as Partial<DashboardWidget>)
      : {};

  const pinned =
    typeof saved.pinned === "boolean"
      ? saved.pinned
      : typeof saved.visible === "boolean"
        ? saved.visible
        : fallback.pinned;

  const result: DashboardWidget = {
    ...fallback,
    ...saved,
    id: typeof saved.id === "string" ? saved.id : fallback.id,
    type: saved.type ?? fallback.type,
    title: typeof saved.title === "string" ? saved.title : fallback.title,
    displayMode: saved.displayMode ?? fallback.displayMode,
    x: typeof saved.x === "number" ? saved.x : fallback.x,
    y: typeof saved.y === "number" ? saved.y : fallback.y,
    width: typeof saved.width === "number" ? saved.width : fallback.width,
    height: typeof saved.height === "number" ? saved.height : fallback.height,
    order: typeof saved.order === "number" ? saved.order : fallback.order,
    pinned,
    visible: pinned,
    color: typeof saved.color === "string" ? saved.color : fallback.color,
    office: typeof saved.office === "string" ? saved.office : fallback.office,
  };

  if (typeof saved.url === "string") {
    result.url = saved.url;
  } else {
    delete result.url;
  }

  return result;
}

function migrateOldSettings(
  dashboard: Record<string, any>,
): DashboardWidget[] {
  const defaults = defaultWidgets();

  return defaults.map((widget) => {
    const oldValue =
      widget.id === "office-notices"
        ? dashboard.officeNotices
        : dashboard.salesNotices;

    if (!oldValue || typeof oldValue !== "object") {
      return widget;
    }

    const pinned =
      typeof oldValue.pinned === "boolean"
        ? oldValue.pinned
        : widget.pinned;

    return {
      ...widget,
      width:
        typeof oldValue.width === "number"
          ? oldValue.width
          : widget.width,
      height:
        typeof oldValue.height === "number"
          ? oldValue.height
          : widget.height,
      pinned,
      visible: pinned,
    };
  });
}

async function loadUserSettings() {
  const settingsQuery = query(
    collection(db, "user_settings"),
    where("user_id", "==", props.userId),
  );

  const snapshot = await getDocs(settingsQuery);

  if (snapshot.empty) {
    const initialWidgets = defaultWidgets();

    const newDoc = await addDoc(collection(db, "user_settings"), {
      user_id: props.userId,
      layout_json: {
        pc: {
          dashboard: {
            widgets: initialWidgets,
          },
        },
        mobile: {
          dashboard: {
            widgets: initialWidgets,
          },
        },
      },
      last_filters: {},
      last_tabs: {},
      updated_at: serverTimestamp(),
    });

    settingsDocId.value = newDoc.id;
    widgets.value = initialWidgets;
    return;
  }

  const settingsDoc = snapshot.docs[0];
  settingsDocId.value = settingsDoc.id;

  const data = settingsDoc.data();
  const layout = data.layout_json ?? {};
  const deviceLayout = layout[device.value] ?? {};
  const dashboard = deviceLayout.dashboard ?? {};

  if (Array.isArray(dashboard.widgets)) {
    const defaults = defaultWidgets();

    widgets.value = dashboard.widgets.map(
      (item: unknown, index: number) => {
        const savedId = (item as Partial<DashboardWidget>)?.id;

        const fallback =
          defaults.find((widget) => widget.id === savedId) ?? {
            id: `widget-${index}`,
            type: "notice" as const,
            title: "",
            displayMode: "thumbnail" as const,
            x: 0,
            y: 0,
            width: 460,
            height: 280,
            order: index,
            visible: true,
            pinned: true,
          };

        return normalizeWidget(item, fallback as DashboardWidget);
      },
    );

    return;
  }

  widgets.value = migrateOldSettings(dashboard);
  await saveUserSettings();
}

async function saveUserSettings() {
  if (!settingsDocId.value) return;

  const widgetsForSave = removeUndefined(widgets.value);

  await updateDoc(doc(db, "user_settings", settingsDocId.value), {
    [`layout_json.${device.value}.dashboard.widgets`]: widgetsForSave,
    updated_at: serverTimestamp(),
  });
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);

  saveTimer = setTimeout(async () => {
    try {
      await saveUserSettings();
      errorMessage.value = "";
    } catch (error) {
      console.error("ウィジェット設定保存エラー:", error);
      errorMessage.value = "ウィジェット設定を保存できませんでした。";
    }
  }, 500);
}

function updateWidgets(value: DashboardWidget[]) {
  widgets.value = value.map((widget) => ({
    ...widget,
    visible: widget.pinned,
  }));

  scheduleSave();
}

function updateWidget(widget: DashboardWidget) {
  widgets.value = widgets.value.map((item) =>
    item.id === widget.id
      ? {
          ...widget,
          visible: widget.pinned,
        }
      : item,
  );

  scheduleSave();
}

async function saveImmediately() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = undefined;
  }

  await saveUserSettings();
}

async function loadNotices() {
  const snapshot = await getDocs(collection(db, "office_notices"));

  allNotices.value = snapshot.docs.map((item) => {
    const data = item.data();

    const notice: Notice = {
      id: item.id,
      text: typeof data.text === "string" ? data.text : "",
      office: typeof data.office === "string" ? data.office : "",
    };

    noticeDrafts[notice.id] = notice.text;
    return notice;
  });

  if (!officeOptions.value.includes(selectedOffice.value)) {
    selectedOffice.value = officeOptions.value[0] ?? props.branch;
  }
}

function hasUnsavedChanges(notices: Notice[]): boolean {
  return notices.some(
    (notice) =>
      (noticeDrafts[notice.id] ?? notice.text) !== notice.text,
  );
}

function cancelNoticeEdits(notices: Notice[]) {
  notices.forEach((notice) => {
    noticeDrafts[notice.id] = notice.text;
    noticeErrors[notice.id] = "";
  });
}

function changeOffice(nextOffice: string) {
  if (nextOffice === selectedOffice.value) return;

  if (
    hasUnsavedChanges(officeNotices.value) &&
    !window.confirm("保存していない編集内容があります。変更を破棄しますか？")
  ) {
    return;
  }

  cancelNoticeEdits(officeNotices.value);
  selectedOffice.value = nextOffice;
}

async function saveNotice(notice: Notice) {
  const text = (noticeDrafts[notice.id] ?? "").trim();

  if (!text) {
    noticeErrors[notice.id] = "メモを入力してください。";
    return;
  }

  noticeSaving[notice.id] = true;
  noticeErrors[notice.id] = "";

  try {
    await updateDoc(doc(db, "office_notices", notice.id), {
      text,
    });

    notice.text = text;
    noticeDrafts[notice.id] = text;
  } catch (error) {
    console.error("メモ保存エラー:", error);
    noticeErrors[notice.id] = "メモを保存できませんでした。";
  } finally {
    noticeSaving[notice.id] = false;
  }
}

async function saveNotices(notices: Notice[]) {
  await Promise.all(notices.map((notice) => saveNotice(notice)));
}

const hiddenWidgets = computed(() =>
  widgets.value
    .filter((widget) => !widget.pinned)
    .sort((a, b) => a.order - b.order),
);

function toggleDashboardWidget(id: string) {
  const widget = widgets.value.find((item) => item.id === id);
  if (!widget) return;

  updateWidget({
    ...widget,
    pinned: !widget.pinned,
    visible: !widget.pinned,
  });
}

function restoreWidget(widget: DashboardWidget) {
  updateWidget({
    ...widget,
    pinned: true,
    visible: true,
  });
}

function openProperties(widget: DashboardWidget) {
  if (widget.type === "iframe") {
    selectedIframe.value = { ...widget };
    showIframeSettings.value = true;
  } else {
    selectedWidget.value = { ...widget };
    showWidgetSettings.value = true;
  }
}

function openWidget(widget: DashboardWidget) {
  if (widget.type === "iframe" && widget.url) {
    window.open(widget.url, "_blank", "noopener,noreferrer");
  }
}

function addIframe() {
  selectedIframe.value = null;
  showIframeSettings.value = true;
}

function saveWidgetSettings(widget: DashboardWidget) {
  updateWidget(widget);
  showWidgetSettings.value = false;
  selectedWidget.value = null;

  void saveImmediately().catch((error) => {
    console.error("ウィジェット設定保存エラー:", error);
    errorMessage.value = "ウィジェット設定を保存できませんでした。";
  });
}

async function saveIframeSettings(widget: DashboardWidget) {
  const id = widget.id || createWidgetId();

  const newWidget: DashboardWidget = {
    ...widget,
    id,
    type: "iframe",
    url: widget.url ?? "",
    visible: widget.pinned,
  };

  const exists = widgets.value.some((item) => item.id === id);

  if (exists) {
    widgets.value = widgets.value.map((item) =>
      item.id === id ? newWidget : item,
    );
  } else {
    const maxOrder = widgets.value.reduce(
      (max, item) => Math.max(max, item.order),
      -1,
    );

    widgets.value = [
      ...widgets.value,
      { ...newWidget, order: maxOrder + 1 },
    ];
  }

  showIframeSettings.value = false;
  selectedIframe.value = null;

  try {
    await saveImmediately();
    errorMessage.value = "";
  } catch (error) {
    console.error("iframe設定保存エラー:", error);
    errorMessage.value = "ウィジェット設定を保存できませんでした。";
  }
}

function closeSettings() {
  showWidgetSettings.value = false;
  showIframeSettings.value = false;
  selectedWidget.value = null;
  selectedIframe.value = null;
}

onMounted(async () => {
  device.value = window.matchMedia("(max-width: 767px)").matches
    ? "mobile"
    : "pc";

  try {
    await loadUserSettings();
    await loadNotices();
  } catch (error) {
    console.error("Dashboard読み込みエラー:", error);
    errorMessage.value = "ダッシュボードの読み込みに失敗しました。";
  } finally {
    loading.value = false;
  }
});

onBeforeUnmount(() => {
  if (saveTimer) clearTimeout(saveTimer);
});

defineExpose({
  toggleDashboardWidget,
  addIframe,
});
</script>

<template>
  <div class="dashboard">
    <div v-if="loading" class="dashboard-loading">
      読み込み中...
    </div>

    <div v-else-if="errorMessage" class="dashboard-error">
      {{ errorMessage }}
    </div>

    <template v-else>
      <WidgetBoard
        :widgets="widgets"
        @update:widgets="updateWidgets"
        @properties="openProperties"
        @open="openWidget"
      >
        <template #office-notices>
          <div class="dashboard-notices">
            <div class="dashboard-notice-editor">
              <div class="dashboard-notice-editor-actions">
                <select
                  class="dashboard-office-select"
                  :value="selectedOffice"
                  aria-label="営業所を選択"
                  @change="changeOffice(($event.target as HTMLSelectElement).value)"
                >
                  <option
                    v-for="office in officeOptions"
                    :key="office"
                    :value="office"
                  >
                    {{ office }}
                  </option>
                </select>

                <button
                  type="button"
                  class="dashboard-notice-title-button primary"
                  :disabled="officeNotices.some((notice) => noticeSaving[notice.id])"
                  @click="saveNotices(officeNotices)"
                >
                  保存
                </button>

                <button
                  type="button"
                  class="dashboard-notice-title-button"
                  :disabled="!hasUnsavedChanges(officeNotices)"
                  @click="cancelNoticeEdits(officeNotices)"
                >
                  キャンセル
                </button>
              </div>

              <article
                v-for="notice in officeNotices"
                :key="notice.id"
                class="dashboard-notice"
              >
                <textarea
                  v-model="noticeDrafts[notice.id]"
                  aria-label="営業所別メモ"
                />

                <p
                  v-if="noticeErrors[notice.id]"
                  class="dashboard-notice-error"
                >
                  {{ noticeErrors[notice.id] }}
                </p>
              </article>

              <p v-if="officeNotices.length === 0" class="dashboard-empty">
                メモはありません。
              </p>
            </div>
          </div>
        </template>

        <template #sales-notices>
          <div class="dashboard-notices">
            <div class="dashboard-notice-editor">
              <div class="dashboard-notice-editor-actions">
                <button
                  type="button"
                  class="dashboard-notice-title-button primary"
                  :disabled="salesNotices.some((notice) => noticeSaving[notice.id])"
                  @click="saveNotices(salesNotices)"
                >
                  保存
                </button>

                <button
                  type="button"
                  class="dashboard-notice-title-button"
                  :disabled="!hasUnsavedChanges(salesNotices)"
                  @click="cancelNoticeEdits(salesNotices)"
                >
                  キャンセル
                </button>
              </div>

              <article
                v-for="notice in salesNotices"
                :key="notice.id"
                class="dashboard-notice"
              >
                <textarea
                  v-model="noticeDrafts[notice.id]"
                  aria-label="営業全体メモ"
                />

                <p
                  v-if="noticeErrors[notice.id]"
                  class="dashboard-notice-error"
                >
                  {{ noticeErrors[notice.id] }}
                </p>
              </article>

              <p v-if="salesNotices.length === 0" class="dashboard-empty">
                メモはありません。
              </p>
            </div>
          </div>
        </template>
      </WidgetBoard>

      <section
        v-if="hiddenWidgets.length > 0"
        class="dashboard-hidden-widgets"
      >
        <h2>非表示のウィジェット</h2>

        <div
          v-for="widget in hiddenWidgets"
          :key="widget.id"
          class="dashboard-hidden-widget"
        >
          <span>{{ widget.title }}</span>

          <div class="dashboard-hidden-actions">
            <button
              type="button"
              @click="restoreWidget(widget)"
            >
              ピン留めして表示
            </button>

            <button
              type="button"
              @click="openProperties(widget)"
            >
              設定
            </button>
          </div>
        </div>
      </section>
    </template>

    <WidgetSettings
      v-if="showWidgetSettings && selectedWidget"
      :widget="selectedWidget"
      @save="saveWidgetSettings"
      @close="closeSettings"
    />

    <IframeSettings
      v-if="showIframeSettings"
      :widget="selectedIframe"
      @save="saveIframeSettings"
      @close="closeSettings"
    />
  </div>
</template>
