import {
  ref,
  computed,
  watch,
  type Ref,
} from "vue";

import {
  getCompany,
  updateCompany,
  getCompanySearchMasters,
  updateCustomerInfo,
  type CustomerInfoUpdate,
} from "../data/adminApi";

import {
  companyLocationFields,
  readLocationFields,
  emptyLocationMasters,
  type CompanyLocationFields,
  type CompanyLocationMasters,
} from "../data/companyLocationTypes";

import type {
  AppPage,
} from "./useAppState";

import {
  customerChanges,
  clearCustomerChanges,
  getCustomerChanges,
  hasCustomerChanges,
} from "./useCustomerInfo";

// ========================================
// 型定義
// ========================================

export interface CompanyHeaderFields
  extends CompanyLocationFields {
  name: string;
  kana: string;
  rep_position: string;
  rep_name: string;
  rep_mobile: string;
  shitei_koujou: string;
  ninshou_koujou: string;
  shinkoukai: string;
  group_name: string;
  rank: string;
  software_id: string;
  b_software_id: string;
  software_start_date: string;
  software_years: string;
  software_end_date: string;
  sales_note: string;
}

export type CompanyHeaderField =
  keyof CompanyHeaderFields;

export interface CompanyHeaderOptions {
  rep_position: string[];
  group_name: string[];
  rank: string[];
}

export interface SoftwareMaster {
  id: string | number;
  name_short: string;
  name?: string;
  maker?: string;
  type?: string;
  purpose?: string;
  sort_no?: number;
  visible?: boolean;
}

interface PrefectureMaster {
  code: string;
  name: string;
}

interface CompanyHeaderMasters
  extends CompanyLocationMasters {
  software: SoftwareMaster[];
  companyOptions?: CompanyHeaderOptions;
}

interface CompanyHeaderResponse {
  company: Record<string, unknown>;
  contacts: Record<string, unknown>[];
}

interface CompanyUpdateResponse {
  success: boolean;
  company: Record<string, unknown>;
}

interface CompanyHeaderState {
  response: CompanyHeaderResponse;
  original: CompanyHeaderFields;
  draft: CompanyHeaderFields;
  saving: boolean;
}

interface CompanyTabItem {
  id: string;
  name: string;
}

interface UseCompanyHeaderOptions {
  currentPage: Ref<AppPage>;
  activeCompanyTabId: Ref<string | null>;
  pageTitle: Ref<string>;
  companyTabs: Ref<CompanyTabItem[]>;
  userId: Ref<string | null>;
}

// ========================================
// 編集対象項目
// ========================================

const headerFields: CompanyHeaderField[] = [
  "name",
  "kana",
  "rep_position",
  "rep_name",
  "rep_mobile",
  "shitei_koujou",
  "ninshou_koujou",
  "shinkoukai",
  "group_name",
  "rank",
  "software_id",
  "b_software_id",
  "software_start_date",
  "software_years",
  "software_end_date",
  "sales_note",
  ...companyLocationFields,
];

// ========================================
// 共通変換処理
// ========================================

function toText(value: unknown): string {
  if (
    value === null ||
    value === undefined
  ) {
    return "";
  }

  return String(value);
}

function toFullWidth(value: string): string {
  return value
    .replace(
      /[\uFF61-\uFF9F]+/g,
      (part) => part.normalize("NFKC")
    )
    .replace(
      /[!-~]/g,
      (character) =>
        String.fromCharCode(
          character.charCodeAt(0) + 0xFEE0
        )
    )
    .replace(/ /g, "　");
}

function toMonth(value: unknown): string {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "";
  }

  if (typeof value === "string") {
    const text = value.trim();

    if (
      /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(text)
    ) {
      return text;
    }

    if (
      /^[1-9]\d{3}\/(0[1-9]|1[0-2])$/.test(text)
    ) {
      return text.replace("/", "-");
    }

    if (
      /^[1-9]\d{3}-(0[1-9]|1[0-2])-\d{2}$/.test(text)
    ) {
      return text.slice(0, 7);
    }
  }

  const date =
    value instanceof Date
      ? value
      : new Date(String(value));

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts =
    new Intl.DateTimeFormat("ja-JP", {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
    }).formatToParts(date);

  const year = parts.find(
    (part) => part.type === "year"
  )?.value;

  const month = parts.find(
    (part) => part.type === "month"
  )?.value;

  if (!year || !month) {
    return "";
  }

  return `${year}-${month}`;
}

function toYears(value: unknown): string {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "";
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return String(value);
  }

  return String(number);
}

function calculateEndMonth(
  startMonth: string,
  years: string
): string {
  if (
    !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(startMonth)
  ) {
    return "";
  }

  if (
    !/^[1-9]\d{0,2}$/.test(years)
  ) {
    return "";
  }

  const [year, month] =
    startMonth.split("-");

  const endYear =
    Number(year) + Number(years);

  if (endYear > 9999) {
    return "";
  }

  return `${endYear}-${month}`;
}

function readFields(
  company: Record<string, unknown>
): CompanyHeaderFields {
  return {
    ...readLocationFields(company),

    name: toText(company.name),
    kana: toText(company.kana),

    rep_position: toText(
      company.rep_position
    ),

    rep_name: toText(
      company.rep_name
    ),

    rep_mobile: toText(
      company.rep_mobile
    ),

    shitei_koujou: toText(
      company.shitei_koujou
    ),

    ninshou_koujou: toText(
      company.ninshou_koujou
    ),

    shinkoukai: toText(
      company.shinkoukai
    ),

    group_name: toText(
      company.group_name
    ),

    rank: toText(company.rank),

    software_id: toText(
      company.software_id
    ),

    b_software_id: toText(
      company.b_software_id
    ),

    software_start_date: toMonth(
      company.software_start_date
    ),

    software_years: toYears(
      company.software_years
    ),

    software_end_date: toMonth(
      company.software_end_date
    ),

    sales_note: toText(
      company.sales_note
    ),
  };
}

// ========================================
// 選択肢管理
// ========================================

function emptyCompanyOptions():
  CompanyHeaderOptions {
  return {
    rep_position: [],
    group_name: [],
    rank: [],
  };
}

function normalizeOptions(
  values: string[] | undefined,
  fullWidth = false
): string[] {
  return [
    ...new Set(
      (values ?? [])
        .map((value) => {
          const text =
            String(value ?? "").trim();

          return fullWidth
            ? toFullWidth(text)
            : text;
        })
        .filter(Boolean)
    ),
  ].sort(
    (a, b) => a.localeCompare(b, "ja")
  );
}

// ========================================
// 会社ヘッダー管理
// ========================================

export function useCompanyHeader(
  options: UseCompanyHeaderOptions
) {
  const {
    currentPage,
    activeCompanyTabId,
    pageTitle,
    companyTabs,
    userId,
  } = options;

  const companyStates = ref(
    new Map<string, CompanyHeaderState>()
  );

  const companyHeaderError = ref("");

  const softwareMaster =
    ref<SoftwareMaster[]>([]);

  const prefectureMaster =
    ref<PrefectureMaster[]>([]);

  const locationMasters =
    ref<CompanyLocationMasters>(
      emptyLocationMasters()
    );

  const companyOptions =
    ref<CompanyHeaderOptions>(
      emptyCompanyOptions()
    );

  const companyMastersReady =
    ref(false);

  let masterRequestId = 0;

  // ======================================
  // マスター取得
  // ======================================

  async function loadCompanyHeaderMasters():
    Promise<boolean> {
    const currentUserId =
      userId.value;

    if (!currentUserId) {
      return false;
    }

    const requestId =
      ++masterRequestId;

    try {
      const response =
        await getCompanySearchMasters<
          CompanyHeaderMasters
        >();

      if (
        requestId !== masterRequestId ||
        userId.value !== currentUserId
      ) {
        return false;
      }

      softwareMaster.value =
        response.software ?? [];

      prefectureMaster.value =
        response.prefectures ?? [];

      locationMasters.value = {
        prefectures:
          response.prefectures ?? [],

        areas:
          response.areas ?? [],

        cities:
          response.cities ?? [],

        staff:
          response.staff ?? [],
      };

      companyOptions.value = {
        rep_position: normalizeOptions(
          response.companyOptions
            ?.rep_position
        ),

        group_name: normalizeOptions(
          response.companyOptions
            ?.group_name
        ),

        rank: normalizeOptions(
          response.companyOptions?.rank,
          true
        ),
      };

      companyMastersReady.value = true;

      return true;

    } catch (error) {
      if (
        requestId !== masterRequestId ||
        userId.value !== currentUserId
      ) {
        return false;
      }

      console.error(
        "Company masters load error:",
        error
      );

      companyHeaderError.value =
        "会社情報の選択肢を取得できませんでした。";

      return false;
    }
  }

  function addSavedCompanyOptions(
    fields: CompanyHeaderFields
  ): void {
    companyOptions.value = {
      rep_position: normalizeOptions([
        ...companyOptions.value.rep_position,
        fields.rep_position,
      ]),

      group_name: normalizeOptions([
        ...companyOptions.value.group_name,
        fields.group_name,
      ]),

      rank: normalizeOptions(
        [
          ...companyOptions.value.rank,
          fields.rank,
        ],
        true
      ),
    };
  }

  // ======================================
  // ログインユーザー変更
  // ======================================

  watch(
    userId,
    (value) => {
      masterRequestId++;

      companyStates.value.clear();
      customerChanges.clear();

      companyHeaderError.value = "";

      softwareMaster.value = [];
      prefectureMaster.value = [];

      locationMasters.value =
        emptyLocationMasters();

      companyOptions.value =
        emptyCompanyOptions();

      companyMastersReady.value = false;

      if (value) {
        void loadCompanyHeaderMasters();
      }
    },
    {
      immediate: true,
      flush: "sync",
    }
  );

  // ======================================
  // 閉じられた会社タブの状態を削除
  // ======================================

  watch(
    () =>
      companyTabs.value.map(
        (tab) => tab.id
      ),

    (ids) => {
      const activeIds =
        new Set(ids);

      for (
        const id of
          companyStates.value.keys()
      ) {
        if (!activeIds.has(id)) {
          companyStates.value.delete(id);
        }
      }

      for (
        const id of customerChanges.keys()
      ) {
        if (!activeIds.has(id)) {
          clearCustomerChanges(id);
        }
      }
    },
    {
      flush: "sync",
    }
  );

  // ======================================
  // 現在表示中の会社
  // ======================================

  const activeState = computed(() => {
    if (
      currentPage.value !== "sales" ||
      !activeCompanyTabId.value
    ) {
      return null;
    }

    return (
      companyStates.value.get(
        activeCompanyTabId.value
      ) ?? null
    );
  });

  const companyHeader = computed(
    () =>
      activeState.value?.response ?? null
  );

  const companyHeaderFields = computed(
    () =>
      activeState.value?.draft ?? null
  );

  const companyHeaderReady = computed(
    () => activeState.value !== null
  );

  const companyHeaderName = computed(
    () => {
      if (currentPage.value !== "sales") {
        return "";
      }

      return (
        companyHeaderFields.value?.name ??
        pageTitle.value
      );
    }
  );

  const companyHeaderKana = computed(
    () =>
      companyHeaderFields.value?.kana ?? ""
  );

  const companyHeaderPosition = computed(
    () =>
      companyHeaderFields.value
        ?.rep_position ?? ""
  );

  const companyHeaderRepresentative =
    computed(
      () =>
        companyHeaderFields.value
          ?.rep_name ?? ""
    );

  const companyHeaderMobile = computed(
    () =>
      companyHeaderFields.value
        ?.rep_mobile ?? ""
  );

  // ======================================
  // 契約終了の自動計算判定
  // ======================================

  const companyContractAuto = computed(
    () => {
      const fields =
        companyHeaderFields.value;

      return (
        fields !== null &&
        fields.software_years !== ""
      );
    }
  );

  // ======================================
  // 編集状態
  // ======================================

  function isStateDirty(
    state: CompanyHeaderState
  ): boolean {
    return headerFields.some(
      (field) =>
        state.original[field] !==
        state.draft[field]
    );
  }

  function isCompanyDirty(
    companyId: string
  ): boolean {
    const state =
      companyStates.value.get(companyId);

    return (
      (state ? isStateDirty(state) : false) ||
      hasCustomerChanges(companyId)
    );
  }

  function isCompanySaving(
    companyId: string
  ): boolean {
    return (
      companyStates.value.get(companyId)
        ?.saving ?? false
    );
  }

  const companyDirty = computed(() => {
    const companyId =
      activeCompanyTabId.value;

    return (
      activeState.value !== null &&
      companyId !== null &&
      isCompanyDirty(companyId)
    );
  });

  const companySaving = computed(
    () =>
      activeState.value?.saving ?? false
  );

  const unsavedCompanyTabs = computed(
    () =>
      companyTabs.value.filter(
        (tab) => isCompanyDirty(tab.id)
      )
  );

  const savingCompanyTabs = computed(
    () =>
      companyTabs.value.filter(
        (tab) => isCompanySaving(tab.id)
      )
  );

  // ======================================
  // 会社情報の編集
  // ======================================

  function updateCompanyHeaderField(
    field: CompanyHeaderField,
    value: string
  ): void {
    const state =
      activeState.value;

    if (!state || state.saving) {
      return;
    }

    if (
      field === "software_end_date" &&
      state.draft.software_years !== ""
    ) {
      return;
    }

    let nextValue = value;

    if (field === "rank") {
      nextValue = toFullWidth(nextValue);
    }

    if (
      field === "software_years" &&
      nextValue !== "" &&
      !/^[1-9]\d{0,2}$/.test(nextValue)
    ) {
      return;
    }

    state.draft[field] = nextValue;

    companyHeaderError.value = "";

    if (
      field === "software_start_date" ||
      field === "software_years"
    ) {
      if (state.draft.software_years !== "") {
        state.draft.software_end_date =
          calculateEndMonth(
            state.draft.software_start_date,
            state.draft.software_years
          );
      }
    }
  }

  // ======================================
  // Google検索
  // ======================================

  function searchCompanyHeader(): void {
    const state =
      activeState.value;

    if (
      !state ||
      !companyMastersReady.value
    ) {
      return;
    }

    const name =
      state.draft.name.trim();

    if (!name) {
      return;
    }

    const prefCode =
      state.draft.pref_code.trim();

    const prefecture =
      prefectureMaster.value.find(
        (item) =>
          String(item.code).trim() ===
          prefCode
      );

    const query = [
      name,
      prefecture?.name ?? "",
    ]
      .filter(Boolean)
      .join(" ");

    const url =
      "https://www.google.com/search?q=" +
      encodeURIComponent(query);

    window.open(
      url,
      "_blank",
      "noopener,noreferrer"
    );
  }

  // ======================================
  // 会社情報の取得
  // ======================================

  watch(
    [
      currentPage,
      activeCompanyTabId,
      userId,
    ],

    async (
      [page, companyId, currentUserId],
      _previous,
      onCleanup
    ) => {
      let cancelled = false;

      onCleanup(() => {
        cancelled = true;
      });

      companyHeaderError.value = "";

      if (
        page !== "sales" ||
        !companyId ||
        !currentUserId
      ) {
        return;
      }

      void loadCompanyHeaderMasters();

      if (
        companyStates.value.has(companyId)
      ) {
        return;
      }

      try {
        const response =
          await getCompany<
            CompanyHeaderResponse
          >(companyId);

        if (
          cancelled ||
          userId.value !== currentUserId
        ) {
          return;
        }

        if (
          !companyTabs.value.some(
            (tab) => tab.id === companyId
          )
        ) {
          return;
        }

        const fields =
          readFields(response.company);

        companyStates.value.set(
          companyId,
          {
            response,

            original: {
              ...fields,
            },

            draft: {
              ...fields,
            },

            saving: false,
          }
        );

      } catch (error) {
        if (
          cancelled ||
          userId.value !== currentUserId
        ) {
          return;
        }

        console.error(
          "Company header load error:",
          error
        );

        companyHeaderError.value =
          "会社情報を取得できませんでした。";
      }
    },
    {
      immediate: true,
    }
  );

  // ======================================
  // 基本情報・顧客情報の共通保存
  // ======================================

  async function saveCompanyHeader():
    Promise<{
      companyId: string;
      name: string;
    } | null> {
    const companyId =
      activeCompanyTabId.value;

    const currentUserId =
      userId.value;

    const state =
      activeState.value;

    if (
      !companyId ||
      !currentUserId ||
      !state ||
      state.saving ||
      !companyDirty.value
    ) {
      return null;
    }

    const draft = {
      ...state.draft,
    };

    draft.name =
      draft.name.trim();

    draft.rep_position =
      draft.rep_position.trim();

    draft.group_name =
      draft.group_name.trim();

    draft.rank =
      toFullWidth(draft.rank.trim());

    if (!draft.name) {
      companyHeaderError.value =
        "会社名を入力してください。";

      return null;
    }

    const contractChanged = [
      "software_start_date",
      "software_years",
      "software_end_date",
    ].some((key) => {
      const field =
        key as CompanyHeaderField;

      return (
        state.original[field] !==
        draft[field]
      );
    });

    if (contractChanged) {
      const start =
        draft.software_start_date;

      const years =
        draft.software_years;

      const end =
        draft.software_end_date;

      const monthPattern =
        /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;

      if (
        start !== "" &&
        !monthPattern.test(start)
      ) {
        companyHeaderError.value =
          "契約開始年月が正しくありません。";

        return null;
      }

      if (
        years !== "" &&
        !/^[1-9]\d{0,2}$/.test(years)
      ) {
        companyHeaderError.value =
          "契約年数は1～999の整数で入力してください。";

        return null;
      }

      if (years !== "") {
        draft.software_end_date =
          calculateEndMonth(start, years);

        if (
          start !== "" &&
          draft.software_end_date === ""
        ) {
          companyHeaderError.value =
            "契約終了年月を計算できません。";

          return null;
        }

      } else if (
        end !== "" &&
        !monthPattern.test(end)
      ) {
        companyHeaderError.value =
          "契約終了年月が正しくありません。";

        return null;
      }
    }

    const changes:
      Partial<CompanyHeaderFields> = {};

    for (const field of headerFields) {
      if (
        state.original[field] !==
        draft[field]
      ) {
        changes[field] = draft[field];
      }
    }

    const customerData: CustomerInfoUpdate =
      getCustomerChanges(companyId);

    const headerChanged =
      Object.keys(changes).length > 0;

    const customerChanged =
      hasCustomerChanges(companyId);

    if (
      !headerChanged &&
      !customerChanged
    ) {
      state.draft = {
        ...state.original,
      };

      return null;
    }

    state.saving = true;

    companyHeaderError.value = "";

    let headerSaved = false;

    function isCurrentState(): boolean {
      return (
        userId.value === currentUserId &&
        companyStates.value.get(companyId!)
          === state
      );
    }

    try {
      // 基本情報の保存

      if (headerChanged) {
        const response =
          await updateCompany<
            CompanyUpdateResponse
          >(
            companyId,
            changes
          );

        if (!response.success) {
          throw new Error(
            "基本情報の保存に失敗しました。"
          );
        }

        if (!isCurrentState()) {
          return null;
        }

        const savedFields =
          readFields(response.company);

        state.response = {
          ...state.response,
          company: response.company,
        };

        state.original = {
          ...savedFields,
        };

        state.draft = {
          ...savedFields,
        };

        headerSaved = true;

        addSavedCompanyOptions(savedFields);

        masterRequestId++;

        void loadCompanyHeaderMasters();
      } else {
        state.draft = {
          ...state.original,
        };
      }

      // 顧客情報の保存

      if (customerChanged) {
        const response =
          await updateCustomerInfo<{
            success: boolean;
            updated: number;
          }>(
            companyId,
            customerData
          );

        if (!response.success) {
          throw new Error(
            "顧客情報の保存に失敗しました。"
          );
        }

        if (!isCurrentState()) {
          return null;
        }

        clearCustomerChanges(companyId);
      }

      return {
        companyId,
        name: state.draft.name,
      };

    } catch (error) {
      console.error(
        "Company header save error:",
        error
      );

      if (
        userId.value === currentUserId &&
        activeCompanyTabId.value === companyId
      ) {
        const message =
          error instanceof Error
            ? error.message
            : "会社情報を保存できませんでした。";

        companyHeaderError.value =
          headerSaved
            ? "基本情報は保存済みです。顧客情報は未保存です。" +
              message
            : message;
      }

      // 基本情報だけ保存された場合も
      // 会社名の変更を親画面へ通知する

      if (
        headerSaved &&
        isCurrentState()
      ) {
        return {
          companyId,
          name: state.draft.name,
        };
      }

      return null;

    } finally {
      state.saving = false;
    }
  }

  // ======================================
  // 公開項目
  // ======================================

  return {
    companyHeader,
    companyHeaderReady,
    companyHeaderFields,

    companyHeaderName,
    companyHeaderKana,
    companyHeaderPosition,
    companyHeaderRepresentative,
    companyHeaderMobile,

    companyHeaderError,

    companyDirty,
    companySaving,

    isCompanyDirty,
    isCompanySaving,

    unsavedCompanyTabs,
    savingCompanyTabs,

    companyContractAuto,

    softwareMaster,
    companyOptions,
    locationMasters,
    companyMastersReady,

    loadCompanyHeaderMasters,
    updateCompanyHeaderField,
    searchCompanyHeader,
    saveCompanyHeader,
  };
}
