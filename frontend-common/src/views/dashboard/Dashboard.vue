<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
} from "vue";

import {
  getDashboardSettings,
  saveDashboardSettings,
  getOfficeNotices,
  updateOfficeNotice,
  getDealerMaster,
} from "../../data/adminApi";

import WidgetBoard from "../../components/common/WidgetBoard.vue";
import WidgetSettings from "../../components/common/WidgetSettings.vue";
import IframeSettings from "../../components/common/IframeSettings.vue";
import HistoryMatrixPreview from "../history/HistoryMatrixPreview.vue";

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

interface DashboardSettingsResponse {
  layout_json: Record<string, any>;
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

const props = defineProps<Props>();

const emit = defineEmits<{
  (event: "open-company-search"): void;
  (event: "open-notices"): void;
  (event: "open-history"): void;
}>();

const SALES_OFFICE = "営業全体";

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

const allNotices = ref<Notice[]>([]);

const dealerMaster =
  ref<DealerMasterItem[]>([]);

const salesNotices = computed(() =>
  allNotices.value.filter(
    (notice) =>
      normalizeOfficeName(notice.office) ===
      SALES_OFFICE
  )
);

const officeOptions = computed(() =>
  [
    ...new Set(
      dealerMaster.value
        .filter(
          (dealer) =>
            dealer.is_internal === true
        )
        .sort(
          (a, b) =>
            a.sort_no - b.sort_no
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

const selectedOffice = ref(
  getDefaultOffice(props.branch)
);

const officeNotices = computed(() =>
  allNotices.value.filter(
    (notice) =>
      normalizeOfficeName(notice.office) ===
      selectedOffice.value
  )
);

const widgets = ref<DashboardWidget[]>([]);

const loading = ref(true);

const errorMessage = ref("");

const device = ref<"pc" | "mobile">("pc");

const selectedWidget =
  ref<DashboardWidget | null>(null);

const selectedIframe =
  ref<DashboardWidget | null>(null);

const showWidgetSettings = ref(false);

const showIframeSettings = ref(false);

const deletingIframe = ref(false);

const noticeDrafts =
  reactive<Record<string, string>>({});

const noticeSaving =
  reactive<Record<string, boolean>>({});

const noticeErrors =
  reactive<Record<string, string>>({});

let saveTimer:
  ReturnType<typeof setTimeout> | undefined;

let saveQueue: Promise<void> =
  Promise.resolve();

// ========================================
// ウィジェット表示状態
// ========================================

const widgetMenuItems = computed(() =>
  [...widgets.value]
    .sort((a, b) => a.order - b.order)
    .map((widget) => ({
      id: widget.id,
      title: widget.title,
      type: widget.type,
      visible: widget.pinned,
      displayMode: widget.displayMode,
    }))
);

const visibleWidgets = computed(() =>
  widgets.value.filter(
    (widget) => widget.pinned
  )
);

// ========================================
// スクロール領域
// ========================================

function getWidgetHeight(
  widget: DashboardWidget
): number {
  return widget.displayMode === "button"
    ? 56
    : Math.max(160, widget.height);
}

const boardWidth = computed(() =>
  visibleWidgets.value.reduce(
    (max, widget) =>
      Math.max(
        max,
        widget.x +
          Math.max(260, widget.width) +
          30
      ),
    320
  )
);

const boardHeight = computed(() =>
  visibleWidgets.value.reduce(
    (max, widget) =>
      Math.max(
        max,
        widget.y +
          getWidgetHeight(widget) +
          30
      ),
    320
  )
);

// ========================================
// 共通処理
// ========================================

function removeUndefined<T>(
  value: T
): T {
  if (Array.isArray(value)) {
    return value.map(
      (item) => removeUndefined(item)
    ) as T;
  }

  if (
    value &&
    typeof value === "object" &&
    !(value instanceof Date)
  ) {
    const result:
      Record<string, unknown> = {};

    for (
      const [key, item] of Object.entries(
        value as Record<string, unknown>
      )
    ) {
      if (item !== undefined) {
        result[key] =
          removeUndefined(item);
      }
    }

    return result as T;
  }

  return value;
}

function createWidgetId(): string {
  const bytes = new Uint8Array(16);

  window.crypto.getRandomValues(bytes);

  return Array.from(
    bytes,
    (byte) =>
      byte.toString(16).padStart(2, "0")
  ).join("");
}

// ========================================
// 初期ウィジェット
// ========================================

function defaultWidgets(): DashboardWidget[] {
  const defaults: DashboardWidget[] = [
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
      office: getDefaultOffice(props.branch),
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
    {
      id: "company-search",
      type: "company-search",
      title: "会社検索一覧",
      displayMode: "thumbnail",
      x: 0,
      y: 300,
      width: 940,
      height: 320,
      order: 2,
      visible: false,
      pinned: false,
      color: "#2563eb",
    },
    {
      id: "paid-leave",
      type: "iframe",
      title: "有給休暇管理",
      displayMode: "thumbnail",
      x: 0,
      y: 640,
      width: 620,
      height: 360,
      order: 3,
      visible: false,
      pinned: false,
      color: "#0891b2",
      url: "https://paid-leave-app-4e0c4.web.app/",
    },
    {
      id: "nextmvtt",
      type: "iframe",
      title: "登録車関連サイト",
      displayMode: "button",
      x: 640,
      y: 640,
      width: 300,
      height: 56,
      order: 4,
      visible: false,
      pinned: false,
      color: "#d97706",
      url: "https://www.nextmvtt.mlit.go.jp/nextmvtt-web/",
    },
    {
      id: "kei-nextmvtt",
      type: "iframe",
      title: "軽自動車関連サイト",
      displayMode: "button",
      x: 640,
      y: 716,
      width: 300,
      height: 56,
      order: 5,
      visible: false,
      pinned: false,
      color: "#8b5cf6",
      url: "https://www.kei-nextmvtt.jp/kei_nextmvtt-web/",
    },
    {
      id: "history-matrix",
      type: "history-matrix",
      title: "履歴・対応一覧",
      displayMode: "thumbnail",
      x: 0,
      y: 1020,
      width: 940,
      height: 360,
      order: 6,
      visible: false,
      pinned: false,
      color: "#3977d5",
    },
  ];

  if (device.value === "mobile") {
    let y = 0;

    return defaults.map((widget) => {
      const result = {
        ...widget,
        x: 0,
        y,
        width: Math.max(
          260,
          Math.min(
            460,
            window.innerWidth - 100
          )
        ),
      };

      y += getWidgetHeight(result) + 20;

      return result;
    });
  }

  return defaults;
}

// ========================================
// 保存済みウィジェットの復元
// ========================================

function normalizeWidget(
  value: unknown,
  fallback: DashboardWidget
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

    id:
      typeof saved.id === "string"
        ? saved.id
        : fallback.id,

    type:
      saved.type ?? fallback.type,

    title:
      typeof saved.title === "string"
        ? saved.title
        : fallback.title,

    displayMode:
      saved.displayMode === "button" ||
      saved.displayMode === "thumbnail"
        ? saved.displayMode
        : fallback.displayMode,

    x:
      typeof saved.x === "number" &&
      Number.isFinite(saved.x)
        ? Math.max(0, saved.x)
        : fallback.x,

    y:
      typeof saved.y === "number" &&
      Number.isFinite(saved.y)
        ? Math.max(0, saved.y)
        : fallback.y,

    width:
      typeof saved.width === "number" &&
      Number.isFinite(saved.width)
        ? Math.max(260, saved.width)
        : fallback.width,

    height:
      typeof saved.height === "number" &&
      Number.isFinite(saved.height)
        ? Math.max(56, saved.height)
        : fallback.height,

    order:
      typeof saved.order === "number" &&
      Number.isFinite(saved.order)
        ? saved.order
        : fallback.order,

    pinned,
    visible: pinned,

    color:
      typeof saved.color === "string"
        ? saved.color
        : fallback.color,

    office:
      typeof saved.office === "string"
        ? saved.office
        : fallback.office,
  };

  if (
    typeof saved.url === "string" &&
    saved.url.trim()
  ) {
    result.url = saved.url;
  } else if (
    typeof fallback.url === "string"
  ) {
    result.url = fallback.url;
  } else {
    delete result.url;
  }

  if (result.id === "history-matrix") {
    result.title = "履歴・対応一覧";
  }

  return result;
}

// ========================================
// 外部サイト表示方式
// ========================================

function isRestrictedIframe(
  widget: DashboardWidget
): boolean {
  if (
    widget.type !== "iframe" ||
    !widget.url
  ) {
    return false;
  }

  try {
    const url = new URL(widget.url);

    return (
      url.hostname ===
        "www.nextmvtt.mlit.go.jp" ||
      url.hostname ===
        "www.kei-nextmvtt.jp"
    );
  } catch {
    return false;
  }
}

function applyIframeRestrictions(
  widget: DashboardWidget
): DashboardWidget {
  if (!isRestrictedIframe(widget)) {
    return widget;
  }

  return {
    ...widget,
    displayMode: "button",
    height: 56,
  };
}

// ========================================
// 未登録ウィジェットの追加
// ========================================

function appendMissingWidgets(
  current: DashboardWidget[],
  defaults: DashboardWidget[]
): DashboardWidget[] {
  const result = [...current];

  const existingIds = new Set(
    result.map(
      (widget) => widget.id
    )
  );

  let nextY = result.reduce(
    (max, widget) =>
      Math.max(
        max,
        widget.y +
          getWidgetHeight(widget) +
          20
      ),
    0
  );

  let nextOrder =
    result.reduce(
      (max, widget) =>
        Math.max(max, widget.order),
      -1
    ) + 1;

  let buttonX = 0;

  for (const widget of defaults) {
    if (existingIds.has(widget.id)) {
      continue;
    }

    if (
      device.value === "pc" &&
      widget.displayMode === "button"
    ) {
      if (
        buttonX > 0 &&
        buttonX + widget.width > 960
      ) {
        buttonX = 0;
        nextY += 76;
      }

      result.push({
        ...widget,
        x: buttonX,
        y: nextY,
        order: nextOrder++,
      });

      buttonX += widget.width + 20;
    } else {
      if (buttonX > 0) {
        buttonX = 0;
        nextY += 76;
      }

      result.push({
        ...widget,
        x: 0,
        y: nextY,
        order: nextOrder++,
      });

      nextY +=
        getWidgetHeight(widget) + 20;
    }

    existingIds.add(widget.id);
  }

  return result;
}

// ========================================
// 旧設定からの移行
// ========================================

function migrateOldSettings(
  dashboard: Record<string, any>
): DashboardWidget[] {
  const defaults = defaultWidgets();

  const notices = defaults
    .filter(
      (widget) =>
        widget.type === "notice"
    )
    .map((widget) => {
      const oldValue =
        widget.id === "office-notices"
          ? dashboard.officeNotices
          : dashboard.salesNotices;

      if (
        !oldValue ||
        typeof oldValue !== "object"
      ) {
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
            ? Math.max(
                260,
                oldValue.width
              )
            : widget.width,

        height:
          typeof oldValue.height === "number"
            ? Math.max(
                160,
                oldValue.height
              )
            : widget.height,

        pinned,
        visible: pinned,
      };
    });

  if (
    !dashboard.officeNotices &&
    !dashboard.salesNotices
  ) {
    return defaults;
  }

  return appendMissingWidgets(
    notices,
    defaults
  );
}

// ========================================
// ユーザー設定読み込み
// ========================================

async function loadUserSettings() {
  const response =
    await getDashboardSettings<
      DashboardSettingsResponse
    >();

  const layout =
    response.layout_json ?? {};

  const deviceLayout =
    layout[device.value] ?? {};

  const dashboard =
    deviceLayout.dashboard ?? {};

  if (Array.isArray(dashboard.widgets)) {
    const defaults = defaultWidgets();

    const savedWidgets: DashboardWidget[] =
      dashboard.widgets.map(
        (item: unknown, index: number) => {
          const savedId =
            (
              item as Partial<DashboardWidget>
            )?.id;

          const fallback =
            defaults.find(
              (widget) =>
                widget.id === savedId
            ) ?? {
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

          return normalizeWidget(
            item,
            fallback as DashboardWidget
          );
        }
      );

    // システム標準ウィジェットのみ補完する。
    // 外部サイトは削除後に復活させない。

    const systemDefaults = defaults.filter(
      (widget) =>
        widget.type !== "iframe"
    );

    const completedWidgets =
      appendMissingWidgets(
        savedWidgets,
        systemDefaults
      );

    widgets.value =
      completedWidgets.map(
        (widget) =>
          applyIframeRestrictions(widget)
      );

    const before = JSON.stringify(
      removeUndefined(savedWidgets)
    );

    const after = JSON.stringify(
      removeUndefined(widgets.value)
    );

    if (before !== after) {
      await saveUserSettings();
    }

    return;
  }

  // 初回利用者・旧設定利用者

  widgets.value =
    migrateOldSettings(dashboard).map(
      (widget) =>
        applyIframeRestrictions(widget)
    );

  await saveUserSettings();
}

// ========================================
// ユーザー設定保存
// ========================================

function saveUserSettings(): Promise<void> {
  const widgetsForSave =
    removeUndefined(widgets.value);

  const currentDevice = device.value;

  const task = saveQueue
    .catch(() => {})
    .then(async () => {
      const response =
        await saveDashboardSettings<{
          success: boolean;
        }>(
          currentDevice,
          widgetsForSave
        );

      if (response.success === false) {
        throw new Error(
          "Dashboard settings save failed"
        );
      }
    });

  saveQueue = task;

  return task;
}

function scheduleSave() {
  if (saveTimer) {
    clearTimeout(saveTimer);
  }

  saveTimer = setTimeout(
    async () => {
      saveTimer = undefined;

      try {
        await saveUserSettings();

        errorMessage.value = "";
      } catch (error) {
        console.error(
          "ウィジェット設定保存エラー:",
          error
        );

        errorMessage.value =
          "ウィジェット設定を保存できませんでした。";
      }
    },
    500
  );
}

function updateWidgets(
  value: DashboardWidget[]
) {
  widgets.value = value.map(
    (widget) =>
      applyIframeRestrictions({
        ...widget,
        visible: widget.pinned,
      })
  );

  scheduleSave();
}

function updateWidget(
  widget: DashboardWidget
) {
  widgets.value = widgets.value.map(
    (item) =>
      item.id === widget.id
        ? applyIframeRestrictions({
            ...widget,
            visible: widget.pinned,
          })
        : item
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

// ========================================
// 連絡事項読み込み
// ========================================

async function loadNotices() {
  const [response, dealers] =
    await Promise.all([
      getOfficeNotices<
        OfficeNoticesResponse
      >(),

      getDealerMaster<
        DealerMasterItem[]
      >(),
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

      noticeDrafts[notice.id] =
        notice.text;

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
}

function hasUnsavedChanges(
  notices: Notice[]
): boolean {
  return notices.some(
    (notice) =>
      (
        noticeDrafts[notice.id] ??
        notice.text
      ) !== notice.text
  );
}

function cancelNoticeEdits(
  notices: Notice[]
) {
  notices.forEach((notice) => {
    noticeDrafts[notice.id] =
      notice.text;

    noticeErrors[notice.id] = "";
  });
}

function changeOffice(
  event: Event
) {
  const target =
    event.target as HTMLSelectElement;

  const nextOffice = target.value;

  if (
    nextOffice === selectedOffice.value
  ) {
    return;
  }

  if (
    officeNotices.value.some(
      (notice) =>
        noticeSaving[notice.id]
    )
  ) {
    target.value = selectedOffice.value;
    return;
  }

  if (
    hasUnsavedChanges(
      officeNotices.value
    ) &&
    !window.confirm(
      "保存していない編集内容があります。変更を破棄しますか？"
    )
  ) {
    target.value = selectedOffice.value;
    return;
  }

  cancelNoticeEdits(
    officeNotices.value
  );

  selectedOffice.value = nextOffice;
}

// ========================================
// 連絡事項保存
// ========================================

async function saveNotice(
  notice: Notice
) {
  if (noticeSaving[notice.id]) {
    return;
  }

  const text =
    (
      noticeDrafts[notice.id] ?? ""
    ).trim();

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
      "メモ保存エラー:",
      error
    );

    noticeErrors[notice.id] =
      "メモを保存できませんでした。";
  } finally {
    noticeSaving[notice.id] = false;
  }
}

async function saveNotices(
  notices: Notice[]
) {
  await Promise.all(
    notices.map(
      (notice) =>
        saveNotice(notice)
    )
  );
}

// ========================================
// ウィジェット表示切替
// ========================================

function toggleDashboardWidget(
  id: string
) {
  const widget = widgets.value.find(
    (item) => item.id === id
  );

  if (!widget) {
    return;
  }

  updateWidget({
    ...widget,
    pinned: !widget.pinned,
    visible: !widget.pinned,
  });
}

// ========================================
// ウィジェット設定
// ========================================

function openProperties(
  widget: DashboardWidget
) {
  if (widget.type === "iframe") {
    selectedIframe.value = {
      ...widget,
    };

    showIframeSettings.value = true;
  } else {
    selectedWidget.value = {
      ...widget,
    };

    showWidgetSettings.value = true;
  }
}

// ========================================
// 画面遷移
// ========================================

function canLeaveDashboard(): boolean {
  if (
    allNotices.value.some(
      (notice) =>
        noticeSaving[notice.id]
    )
  ) {
    return false;
  }

  if (
    hasUnsavedChanges(
      allNotices.value
    ) &&
    !window.confirm(
      "保存していない編集内容があります。変更を破棄しますか？"
    )
  ) {
    return false;
  }

  return true;
}

function openCompanySearch() {
  if (!canLeaveDashboard()) {
    return;
  }

  emit("open-company-search");
}

function openNotices() {
  if (!canLeaveDashboard()) {
    return;
  }

  emit("open-notices");
}

function openHistory() {
  if (!canLeaveDashboard()) {
    return;
  }

  emit("open-history");
}

function handleNoticeDoubleClick(
  event: MouseEvent
) {
  const target = event.target;

  if (
    target instanceof Element &&
    target.closest(
      "button, select, option, input, a"
    )
  ) {
    return;
  }

  openNotices();
}

function openWidget(
  widget: DashboardWidget
) {
  if (widget.type === "notice") {
    openNotices();
    return;
  }

  if (widget.type === "company-search") {
    openCompanySearch();
    return;
  }

  if (widget.type === "history-matrix") {
    openHistory();
    return;
  }

  if (
    widget.type === "iframe" &&
    widget.url
  ) {
    try {
      const url = new URL(widget.url);

      if (
        url.protocol !== "https:" &&
        url.protocol !== "http:"
      ) {
        return;
      }

      window.open(
        url.href,
        "_blank",
        "noopener,noreferrer"
      );
    } catch {
      errorMessage.value =
        "外部サイトのURLが正しくありません。";
    }
  }
}

// ========================================
// iframe追加
// ========================================

function addIframe() {
  selectedIframe.value = null;

  showIframeSettings.value = true;
}

// ========================================
// ウィジェット設定保存
// ========================================

function saveWidgetSettings(
  widget: DashboardWidget
) {
  updateWidget(widget);

  showWidgetSettings.value = false;

  selectedWidget.value = null;

  void saveImmediately().catch(
    (error) => {
      console.error(
        "ウィジェット設定保存エラー:",
        error
      );

      errorMessage.value =
        "ウィジェット設定を保存できませんでした。";
    }
  );
}

async function saveIframeSettings(
  widget: DashboardWidget
) {
  if (deletingIframe.value) {
    return;
  }

  const id =
    widget.id || createWidgetId();

  const newWidget: DashboardWidget =
    applyIframeRestrictions({
      ...widget,
      id,
      type: "iframe",
      url: widget.url ?? "",
      visible: widget.pinned,
    });

  const exists = widgets.value.some(
    (item) => item.id === id
  );

  if (exists) {
    widgets.value = widgets.value.map(
      (item) =>
        item.id === id
          ? newWidget
          : item
    );
  } else {
    const maxOrder =
      widgets.value.reduce(
        (max, item) =>
          Math.max(max, item.order),
        -1
      );

    widgets.value = [
      ...widgets.value,
      {
        ...newWidget,
        order: maxOrder + 1,
      },
    ];
  }

  showIframeSettings.value = false;

  selectedIframe.value = null;

  try {
    await saveImmediately();

    errorMessage.value = "";
  } catch (error) {
    console.error(
      "iframe設定保存エラー:",
      error
    );

    errorMessage.value =
      "ウィジェット設定を保存できませんでした。";
  }
}

// ========================================
// 外部サイト削除
// ========================================

async function deleteIframeSettings(
  id: string
) {
  if (deletingIframe.value) {
    return;
  }

  const target = widgets.value.find(
    (widget) =>
      widget.id === id &&
      widget.type === "iframe"
  );

  if (!target) {
    return;
  }

  deletingIframe.value = true;

  const previousWidgets = [
    ...widgets.value,
  ];

  widgets.value = widgets.value.filter(
    (widget) => widget.id !== id
  );

  try {
    await saveImmediately();

    showIframeSettings.value = false;

    selectedIframe.value = null;

    errorMessage.value = "";
  } catch (error) {
    widgets.value = previousWidgets;

    console.error(
      "外部サイト削除エラー:",
      error
    );

    errorMessage.value =
      "外部サイトを削除できませんでした。";

    window.alert(
      "外部サイトを削除できませんでした。"
    );
  } finally {
    deletingIframe.value = false;
  }
}

function closeSettings() {
  if (deletingIframe.value) {
    return;
  }

  showWidgetSettings.value = false;

  showIframeSettings.value = false;

  selectedWidget.value = null;

  selectedIframe.value = null;
}

// ========================================
// 初期化
// ========================================

onMounted(async () => {
  device.value = window.matchMedia(
    "(max-width: 767px)"
  ).matches
    ? "mobile"
    : "pc";

  try {
    await loadUserSettings();

    await loadNotices();
  } catch (error) {
    console.error(
      "Dashboard読み込みエラー:",
      error
    );

    errorMessage.value =
      "ダッシュボードの読み込みに失敗しました。";

    if (widgets.value.length === 0) {
      widgets.value = defaultWidgets();
    }
  } finally {
    loading.value = false;
  }
});

onBeforeUnmount(() => {
  if (saveTimer) {
    clearTimeout(saveTimer);

    saveTimer = undefined;

    void saveUserSettings().catch(
      (error) => {
        console.error(
          "ウィジェット設定保存エラー:",
          error
        );
      }
    );
  }
});

// ========================================
// App.vueへの公開
// ========================================

defineExpose({
  toggleDashboardWidget,
  addIframe,
  widgetMenuItems,
});
</script>

<template>
  <div class="dashboard dashboard-workspace">

    <div
      v-if="loading"
      class="dashboard-loading"
    >
      読み込み中...
    </div>

    <template v-else>

      <div
        v-if="errorMessage"
        class="dashboard-error"
      >
        {{ errorMessage }}
      </div>

      <!-- ダッシュボードスクロール領域 -->

      <div class="dashboard-scroll">

        <div
          class="dashboard-board-content"
          :style="{
            minWidth: `${boardWidth}px`,
            minHeight: `${boardHeight}px`,
          }"
        >

          <WidgetBoard
            :widgets="widgets"
            @update:widgets="updateWidgets"
            @properties="openProperties"
            @open="openWidget"
          >

            <!-- 履歴・対応一覧 -->

            <template #history-matrix>
              <div
                class="dashboard-company-preview dashboard-openable"
                title="ダブルクリックで履歴・対応一覧を開く"
                @dblclick.stop="openHistory"
              >
                <HistoryMatrixPreview />
              </div>
            </template>

            <!-- 会社検索一覧 -->

            <template #company-search>
              <div
                class="dashboard-company-preview dashboard-openable"
                title="ダブルクリックで会社検索一覧を開く"
                @dblclick.stop="openCompanySearch"
              >
                <slot name="company-search-preview">
                  <div class="widget-empty-message">
                    ダブルクリックで会社検索一覧を開く
                  </div>
                </slot>
              </div>
            </template>

            <!-- 営業所別連絡事項 -->

            <template #office-notices>
              <div
                class="dashboard-notices dashboard-openable"
                @dblclick.stop="handleNoticeDoubleClick"
              >
                <div class="dashboard-notice-editor">

                  <div
                    class="dashboard-notice-editor-actions"
                    @dblclick.stop
                  >

                    <select
                      class="dashboard-office-select"
                      :value="selectedOffice"
                      aria-label="営業所を選択"
                      :disabled="
                        officeNotices.some(
                          (notice) =>
                            noticeSaving[notice.id]
                        )
                      "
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

                    <button
                      type="button"
                      class="dashboard-notice-title-button primary"
                      :disabled="
                        officeNotices.some(
                          (notice) =>
                            noticeSaving[notice.id]
                        )
                      "
                      @click="saveNotices(officeNotices)"
                    >
                      保存
                    </button>

                    <button
                      type="button"
                      class="dashboard-notice-title-button"
                      :disabled="
                        !hasUnsavedChanges(officeNotices) ||
                        officeNotices.some(
                          (notice) =>
                            noticeSaving[notice.id]
                        )
                      "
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
                      title="ダブルクリックでお知らせ画面を開く"
                      :disabled="noticeSaving[notice.id]"
                    />

                    <p
                      v-if="noticeErrors[notice.id]"
                      class="dashboard-notice-error"
                    >
                      {{ noticeErrors[notice.id] }}
                    </p>
                  </article>

                  <p
                    v-if="officeNotices.length === 0"
                    class="dashboard-empty"
                  >
                    メモはありません。
                  </p>

                </div>
              </div>
            </template>

            <!-- 営業連絡事項 -->

            <template #sales-notices>
              <div
                class="dashboard-notices dashboard-openable"
                @dblclick.stop="handleNoticeDoubleClick"
              >
                <div class="dashboard-notice-editor">

                  <div
                    class="dashboard-notice-editor-actions"
                    @dblclick.stop
                  >

                    <button
                      type="button"
                      class="dashboard-notice-title-button primary"
                      :disabled="
                        salesNotices.some(
                          (notice) =>
                            noticeSaving[notice.id]
                        )
                      "
                      @click="saveNotices(salesNotices)"
                    >
                      保存
                    </button>

                    <button
                      type="button"
                      class="dashboard-notice-title-button"
                      :disabled="
                        !hasUnsavedChanges(salesNotices) ||
                        salesNotices.some(
                          (notice) =>
                            noticeSaving[notice.id]
                        )
                      "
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
                      title="ダブルクリックでお知らせ画面を開く"
                      :disabled="noticeSaving[notice.id]"
                    />

                    <p
                      v-if="noticeErrors[notice.id]"
                      class="dashboard-notice-error"
                    >
                      {{ noticeErrors[notice.id] }}
                    </p>
                  </article>

                  <p
                    v-if="salesNotices.length === 0"
                    class="dashboard-empty"
                  >
                    メモはありません。
                  </p>

                </div>
              </div>
            </template>

          </WidgetBoard>

        </div>

      </div>

    </template>

    <!-- ウィジェット設定 -->

    <WidgetSettings
      v-if="showWidgetSettings && selectedWidget"
      :widget="selectedWidget"
      @save="saveWidgetSettings"
      @close="closeSettings"
    />

    <!-- iframe設定 -->

    <IframeSettings
      v-if="showIframeSettings"
      :widget="selectedIframe"
      @save="saveIframeSettings"
      @delete="deleteIframeSettings"
      @close="closeSettings"
    />

  </div>
</template>
