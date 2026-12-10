<script setup lang="ts">
import {
  computed,
  ref,
  watch,
  inject,
  onBeforeUnmount,
} from "vue";

import type {
  CompanyHeaderFields,
  CompanyHeaderField,
} from "../composables/useCompanyHeader";

import {
  emptyLocationMasters,
  type CompanyLocationMasters,
  type LocationCity,
} from "../data/companyLocationTypes";

import {
  getCompanySearchMasters,
} from "../data/adminApi";

import {
  formatPostalCode,
  searchByPostalCode,
  searchByAddress,
  type PostalAddress,
} from "../data/postalCodeApi";

import "./CompanyLocationFields.css";

// ========================================
// Props・イベント
// ========================================

const props = defineProps<{
  fields: CompanyHeaderFields;
  disabled: boolean;
}>();

const emit = defineEmits<{
  (
    event: "update-field",
    field: CompanyHeaderField,
    value: string
  ): void;
}>();

const confirmDeleteActiveCompany =
  inject<() => void>(
    "confirmDeleteActiveCompany"
  );

// ========================================
// 状態管理
// ========================================

const masters = ref<CompanyLocationMasters>(
  emptyLocationMasters()
);

const mastersReady = ref(false);
const searching = ref(false);

const postalCandidates =
  ref<PostalAddress[]>([]);

const districtCandidates =
  ref<LocationCity[]>([]);

const searchMode =
  ref<"postal" | "address">("postal");

const dialogMessage = ref("");
const dialogTitle = ref("");
const dialogAction = ref<(() => void) | null>(null);

let requestId = 0;
let masterRequestId = 0;

let postalTimer:
  ReturnType<typeof setTimeout> | null = null;

let masterPromise: Promise<void> | null = null;

// ========================================
// メッセージ・確認モーダル
// ========================================

function showMessage(
  message: string,
  title = "確認"
): void {
  dialogTitle.value = title;
  dialogMessage.value = message;
  dialogAction.value = null;
}

function showConfirm(
  message: string,
  action: () => void
): void {
  dialogTitle.value = "住所変更の確認";
  dialogMessage.value = message;
  dialogAction.value = action;
}

function closeDialog(): void {
  dialogMessage.value = "";
  dialogAction.value = null;
}

function acceptDialog(): void {
  const action = dialogAction.value;

  closeDialog();

  if (!props.disabled) {
    action?.();
  }
}

// ========================================
// マスター取得
// ========================================

async function loadMasters(): Promise<void> {
  if (mastersReady.value) {
    return;
  }

  if (masterPromise) {
    return masterPromise;
  }

  const currentRequest = ++masterRequestId;

  masterPromise = (async () => {
    try {
      const result =
        await getCompanySearchMasters<
          CompanyLocationMasters
        >();

      if (
        currentRequest !== masterRequestId
      ) {
        return;
      }

      masters.value = {
        prefectures:
          result.prefectures ?? [],

        areas:
          result.areas ?? [],

        cities:
          result.cities ?? [],

        staff:
          result.staff ?? [],
      };

      mastersReady.value = true;
    } catch (error) {
      if (
        currentRequest !== masterRequestId
      ) {
        return;
      }

      console.error(
        "Location masters error:",
        error
      );

      showMessage(
        "所在地マスターを取得できませんでした。",
        "エラー"
      );
    } finally {
      masterPromise = null;
    }
  })();

  return masterPromise;
}

// ========================================
// 共通処理
// ========================================

function toId(value: unknown): string {
  return String(value ?? "").trim();
}

function normalizeAddress(
  value: string
): string {
  return value
    .normalize("NFKC")
    .replace(/\s/g, "");
}

function updateField(
  field: CompanyHeaderField,
  value: string
): void {
  if (props.disabled) {
    return;
  }

  emit("update-field", field, value);
}

function updateInput(
  field: CompanyHeaderField,
  event: Event
): void {
  const target =
    event.target as HTMLInputElement;

  updateField(field, target.value);
}

function clearPostalTimer(): void {
  if (postalTimer !== null) {
    clearTimeout(postalTimer);
    postalTimer = null;
  }
}

function cancelSearch(): void {
  requestId++;

  clearPostalTimer();

  searching.value = false;
  postalCandidates.value = [];
  districtCandidates.value = [];

  closeDialog();
}

// ========================================
// 都道府県
// ========================================

const prefectureOptions = computed(() => {
  return masters.value.prefectures.filter(
    (item) =>
      item.visible !== false ||
      toId(item.code) ===
        props.fields.pref_code
  );
});

const selectedPrefecture = computed(() => {
  return masters.value.prefectures.find(
    (item) =>
      toId(item.code) ===
        props.fields.pref_code
  );
});

// ========================================
// 区・市町村
// ========================================

function isSplitParent(
  city: LocationCity
): boolean {
  const code = toId(city.city_code);
  const base = toId(city.base_city_code);

  if (!code || code !== base) {
    return false;
  }

  return masters.value.cities.some(
    (item) =>
      toId(item.prefecture_code) ===
        toId(city.prefecture_code) &&
      toId(item.base_city_code) === base &&
      toId(item.city_code) !== base
  );
}

function cityLabel(
  city: LocationCity
): string {
  const code = toId(city.city_code);
  const base = toId(city.base_city_code);

  if (code.length === 7 && code !== base) {
    const parent =
      masters.value.cities.find(
        (item) =>
          toId(item.city_code) === base &&
          toId(item.prefecture_code) ===
            toId(city.prefecture_code)
      );

    if (parent) {
      return `${parent.name} ${city.name}`;
    }
  }

  return city.name;
}

const cityOptions = computed(() => {
  return masters.value.cities.filter(
    (item) => {
      if (
        toId(item.prefecture_code) !==
          props.fields.pref_code
      ) {
        return false;
      }

      const selected =
        toId(item.id) ===
          props.fields.city_id;

      return (
        selected ||
        (
          item.enabled !== false &&
          !isSplitParent(item)
        )
      );
    }
  );
});

const selectedCity = computed(() => {
  return masters.value.cities.find(
    (item) =>
      toId(item.id) ===
        props.fields.city_id
  );
});

// ========================================
// 営業エリア
// ========================================

const selectedArea = computed(() => {
  const areaId =
    selectedCity.value
      ? toId(
          selectedCity.value.sales_area_id
        )
      : props.fields.sales_area_id;

  return masters.value.areas.find(
    (item) =>
      toId(item.id) === areaId
  );
});

const areaName = computed(() => {
  return selectedArea.value?.name ?? "";
});

// ========================================
// 担当者
// ========================================

const areaUserId = computed(() => {
  return toId(
    selectedArea.value?.user_id
  );
});

const staffOptions = computed(() => {
  return masters.value.staff.filter(
    (item) =>
      toId(item.id) ===
        props.fields.user_id ||
      (
        item.enabled === true &&
        item.is_employee === true
      )
  );
});

function staffName(id: string): string {
  if (!id) {
    return "未設定";
  }

  const staff =
    masters.value.staff.find(
      (item) => toId(item.id) === id
    );

  return (
    staff?.name_short ||
    staff?.name ||
    id
  );
}

const defaultStaffLabel = computed(() => {
  return staffName(
    areaUserId.value
  );
});

// ========================================
// マスター変更
// ========================================

function changePrefecture(
  event: Event
): void {
  const value = (
    event.target as HTMLSelectElement
  ).value;

  if (
    value === props.fields.pref_code
  ) {
    return;
  }

  cancelSearch();

  updateField("pref_code", value);
  updateField("city_id", "");
  updateField("sales_area_id", "");
}

function applyCity(
  city: LocationCity
): void {
  updateField(
    "pref_code",
    toId(city.prefecture_code)
  );

  updateField(
    "city_id",
    toId(city.id)
  );

  updateField(
    "sales_area_id",
    toId(city.sales_area_id)
  );

  districtCandidates.value = [];
}

function changeCity(
  event: Event
): void {
  const value = (
    event.target as HTMLSelectElement
  ).value;

  cancelSearch();

  if (!value) {
    updateField("city_id", "");
    updateField("sales_area_id", "");
    return;
  }

  const city =
    masters.value.cities.find(
      (item) =>
        toId(item.id) === value
    );

  if (
    !city ||
    city.enabled === false ||
    isSplitParent(city)
  ) {
    return;
  }

  applyCity(city);
}

function changeStaff(
  event: Event
): void {
  const value = (
    event.target as HTMLSelectElement
  ).value;

  updateField("user_id", value);
}

// ========================================
// 郵便番号
// ========================================

const postalDisplay = computed(() => {
  return formatPostalCode(
    props.fields.postal_code
  );
});

function postalInput(
  event: Event
): void {
  const target =
    event.target as HTMLInputElement;

  const value = target.value
    .normalize("NFKC")
    .replace(/[^\d]/g, "")
    .slice(0, 7);

  const formatted =
    value.length > 3
      ? value.slice(0, 3) +
        "-" +
        value.slice(3)
      : value;

  target.value = formatted;

  cancelSearch();

  updateField(
    "postal_code",
    formatted
  );

  if (value.length === 7) {
    postalTimer = setTimeout(() => {
      postalTimer = null;

      void lookupPostalCode();
    }, 450);
  }
}

async function lookupPostalCode():
  Promise<void> {
  if (props.disabled) {
    return;
  }

  clearPostalTimer();

  const digits =
    props.fields.postal_code
      .normalize("NFKC")
      .replace(/[^\d]/g, "");

  if (digits.length !== 7) {
    showMessage(
      "郵便番号を7桁で入力してください。"
    );

    return;
  }

  await runPostalSearch(
    "postal",
    digits
  );
}

// ========================================
// 住所から郵便番号検索
// ========================================

function addressInput(
  event: Event
): void {
  cancelSearch();

  updateInput(
    "address1",
    event
  );
}

function addressSearchKeyword():
  string {
  let address =
    props.fields.address1
      .normalize("NFKC")
      .trim();

  if (!address) {
    return "";
  }

  // 番地以降は検索に送信しない
  address = address
    .split(/[0-9]/)[0]
    .replace(/[-－ー\s]+$/, "")
    .trim();

  if (!address) {
    return "";
  }

  const prefecture =
    selectedPrefecture.value?.name ??
    "";

  if (
    prefecture &&
    !address.startsWith(prefecture)
  ) {
    address =
      prefecture + address;
  }

  return address;
}

async function lookupAddress():
  Promise<void> {
  if (props.disabled) {
    return;
  }

  const keyword =
    addressSearchKeyword();

  if (!keyword) {
    showMessage(
      "住所1を入力してください。"
    );

    return;
  }

  await runPostalSearch(
    "address",
    keyword
  );
}

// ========================================
// 郵便番号検索実行
// ========================================

async function runPostalSearch(
  mode: "postal" | "address",
  keyword: string
): Promise<void> {
  const currentRequest =
    ++requestId;

  searching.value = true;
  searchMode.value = mode;

  postalCandidates.value = [];
  districtCandidates.value = [];

  closeDialog();

  try {
    if (!mastersReady.value) {
      await loadMasters();
    }

    if (
      currentRequest !== requestId ||
      !mastersReady.value ||
      props.disabled
    ) {
      return;
    }

    const results =
      mode === "postal"
        ? await searchByPostalCode(
            keyword
          )
        : await searchByAddress(
            keyword
          );

    if (
      currentRequest !== requestId ||
      props.disabled
    ) {
      return;
    }

    if (results.length === 0) {
      showMessage(
        "該当する住所・郵便番号が見つかりませんでした。"
      );

      return;
    }

    const first = results[0];

    if (
      results.length === 1 &&
      first
    ) {
      applyPostalCandidate(first);
      return;
    }

    postalCandidates.value =
      results;
  } catch (error) {
    if (
      currentRequest !== requestId
    ) {
      return;
    }

    console.error(
      "Postal search error:",
      error
    );

    showMessage(
      "郵便番号検索に失敗しました。",
      "エラー"
    );
  } finally {
    if (
      currentRequest === requestId
    ) {
      searching.value = false;
    }
  }
}

// ========================================
// JISコード照合
// ========================================

function normalizeJisCode(
  value: unknown
): string {
  const code = toId(value);

  if (/^\d{6}$/.test(code)) {
    return code.slice(0, 5);
  }

  return code;
}

function findMatchingCities(
  candidate: PostalAddress
): LocationCity[] {
  const jisCode =
    normalizeJisCode(
      candidate.jis_code
    );

  if (!jisCode) {
    return [];
  }

  return masters.value.cities.filter(
    (item) =>
      item.enabled !== false &&
      !isSplitParent(item) &&
      toId(item.prefecture_code) ===
        candidate.pref_code &&
      normalizeJisCode(
        item.base_city_code
      ) === jisCode
  );
}

// ========================================
// 郵便番号候補を適用
// ========================================

function commitPostalCandidate(
  candidate: PostalAddress,
  newAddress: string | null
): void {
  if (props.disabled) {
    return;
  }

  postalCandidates.value = [];

  updateField(
    "postal_code",
    formatPostalCode(
      candidate.postal_code
    )
  );

  if (newAddress !== null) {
    updateField(
      "address1",
      newAddress
    );
  }

  const cities =
    findMatchingCities(
      candidate
    );

  const currentCity = cities.find(
    (item) =>
      toId(item.id) ===
        props.fields.city_id
  );

  updateField(
    "pref_code",
    candidate.pref_code
  );

  // 現在の地区が候補内なら維持
  if (currentCity) {
    applyCity(currentCity);
    return;
  }

  // 1件の場合のみ自動設定
  const firstCity = cities[0];

  if (
    cities.length === 1 &&
    firstCity
  ) {
    applyCity(firstCity);
    return;
  }

  updateField("city_id", "");
  updateField("sales_area_id", "");

  // 独自地区が複数ある場合は手動選択
  if (cities.length > 1) {
    districtCandidates.value = cities;
    return;
  }

  showMessage(
    "対応する区・市町村を選択してください。"
  );
}

function applyPostalCandidate(
  candidate: PostalAddress
): void {
  if (props.disabled) {
    return;
  }

  // 住所検索の場合は入力済み住所を維持
  if (
    searchMode.value === "address"
  ) {
    commitPostalCandidate(
      candidate,
      null
    );

    return;
  }

  const oldAddress =
    props.fields.address1.trim();

  const newAddress =
    candidate.city +
    candidate.town;

  const oldNormalized =
    normalizeAddress(oldAddress);

  const newNormalized =
    normalizeAddress(newAddress);

  const fullNormalized =
    normalizeAddress(
      candidate.address
    );

  if (!oldAddress) {
    commitPostalCandidate(
      candidate,
      newAddress
    );

    return;
  }

  if (
    oldNormalized.startsWith(
      newNormalized
    ) ||
    oldNormalized.startsWith(
      fullNormalized
    )
  ) {
    commitPostalCandidate(
      candidate,
      null
    );

    return;
  }

  // 確認なしで既存住所を変更しない
  postalCandidates.value = [];

  showConfirm(
    "住所1を次の住所に変更しますか？\n\n" +
      newAddress +
      "\n\n現在の住所：\n" +
      oldAddress,

    () => {
      commitPostalCandidate(
        candidate,
        newAddress
      );
    }
  );
}

// ========================================
// 地図・電話番号検索
// ========================================

function openMap(): void {
  const prefecture =
    selectedPrefecture.value?.name ??
    "";

  let address =
    props.fields.address1.trim();

  if (
    prefecture &&
    !address.startsWith(prefecture)
  ) {
    address =
      prefecture + address;
  }

  const query = [
    address,
    props.fields.address2.trim(),
  ]
    .filter(Boolean)
    .join(" ");

  if (!query) {
    return;
  }

  window.open(
    "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(query),
    "_blank",
    "noopener,noreferrer"
  );
}

function searchTelephone(): void {
  const telephone =
    props.fields.tel.trim();

  if (!telephone) {
    return;
  }

  window.open(
    "https://www.google.com/search?q=" +
      encodeURIComponent(telephone),
    "_blank",
    "noopener,noreferrer"
  );
}

// ========================================
// URL
// ========================================

const websiteUrl = computed(() => {
  const value =
    props.fields.url.trim();

  if (!value) {
    return "";
  }

  try {
    const url = new URL(
      /^[a-z][a-z\d+.-]*:/i.test(value)
        ? value
        : `https://${value}`
    );

    if (
      url.protocol !== "http:" &&
      url.protocol !== "https:"
    ) {
      return "";
    }

    return url.href;
  } catch {
    return "";
  }
});

function openWebsite(): void {
  if (!websiteUrl.value) {
    return;
  }

  window.open(
    websiteUrl.value,
    "_blank",
    "noopener,noreferrer"
  );
}

// ========================================
// 会社削除
// ========================================

function requestDeleteCompany(): void {
  if (props.disabled) {
    return;
  }

  confirmDeleteActiveCompany?.();
}

// ========================================
// ライフサイクル
// ========================================

watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) {
      cancelSearch();
      return;
    }

    void loadMasters();
  },
  {
    immediate: true,
  }
);

onBeforeUnmount(() => {
  cancelSearch();
  masterRequestId++;
});
</script>

<template>
  <section class="company-location-fields">

    <!-- 1行目 -->
    <div class="location-top-row">

      <!-- 郵便番号 -->
      <div class="location-field location-postal">
        <label class="location-label">
          郵便番号
        </label>

        <div class="location-input-group">
          <input
            class="location-input"
            type="text"
            inputmode="numeric"
            maxlength="8"
            autocomplete="off"
            placeholder="000-0000"
            aria-label="郵便番号"
            :value="postalDisplay"
            :disabled="disabled"
            @input="postalInput"
            @keydown.enter.prevent="lookupPostalCode"
          />

          <button
            class="location-icon-button"
            type="button"
            title="郵便番号から住所検索"
            aria-label="郵便番号から住所検索"
            :disabled="disabled || searching"
            @click="lookupPostalCode"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
          </button>
        </div>
      </div>

      <!-- 都道府県 -->
      <div class="location-field location-prefecture">
        <label class="location-label">
          都道府県
        </label>

        <select
          class="location-input"
          aria-label="都道府県"
          :value="fields.pref_code"
          :disabled="disabled || !mastersReady"
          @change="changePrefecture"
        >
          <option value="">
            —
          </option>

          <option
            v-if="
              fields.pref_code &&
              !prefectureOptions.some(
                item =>
                  toId(item.code) === fields.pref_code
              )
            "
            :value="fields.pref_code"
          >
            {{ fields.pref_code }}
          </option>

          <option
            v-for="item in prefectureOptions"
            :key="item.code"
            :value="toId(item.code)"
          >
            {{ item.name }}
          </option>
        </select>
      </div>

      <!-- 区・市町村 -->
      <div class="location-field location-city">
        <label class="location-label">
          区・市町村
        </label>

        <select
          class="location-input"
          aria-label="区・市町村"
          :value="fields.city_id"
          :disabled="
            disabled ||
            !mastersReady ||
            !fields.pref_code
          "
          @change="changeCity"
        >
          <option value="">
            —
          </option>

          <option
            v-if="
              fields.city_id &&
              !cityOptions.some(
                item =>
                  toId(item.id) === fields.city_id
              )
            "
            :value="fields.city_id"
          >
            {{ fields.city_id }}
          </option>

          <option
            v-for="item in cityOptions"
            :key="item.id"
            :value="toId(item.id)"
            :disabled="
              item.enabled === false ||
              isSplitParent(item)
            "
          >
            {{ cityLabel(item) }}
          </option>
        </select>
      </div>

      <!-- 営業エリア -->
      <div class="location-field location-area">
        <label class="location-label">
          営業エリア
        </label>

        <input
          class="location-input location-readonly"
          type="text"
          aria-label="営業エリア"
          :value="areaName"
          readonly
          tabindex="-1"
        />
      </div>

      <!-- 担当者 -->
      <div class="location-field location-staff">
        <label class="location-label">
          担当者
        </label>

        <select
          class="location-input"
          aria-label="担当者"
          :class="{
            'location-staff-override':
              fields.user_id
          }"
          :value="fields.user_id"
          :disabled="
            disabled ||
            !mastersReady
          "
          @change="changeStaff"
        >
          <option value="">
            {{ defaultStaffLabel }}
          </option>

          <option
            v-if="
              fields.user_id &&
              !staffOptions.some(
                item =>
                  toId(item.id) === fields.user_id
              )
            "
            :value="fields.user_id"
          >
            {{ fields.user_id }} *
          </option>

          <option
            v-for="item in staffOptions"
            :key="item.id"
            :value="toId(item.id)"
          >
            {{ item.name_short || item.name }} *
          </option>
        </select>
      </div>

      <!-- 電話帳 -->
      <div class="location-field location-directory">
        <label class="location-label">
          電話帳
        </label>

        <input
          class="location-input"
          type="text"
          maxlength="255"
          aria-label="電話帳"
          :value="fields.denwachou"
          :disabled="disabled"
          @input="updateInput('denwachou', $event)"
        />
      </div>

      <!-- 削除 -->
      <button
        class="location-delete-button"
        type="button"
        title="会社を削除"
        :disabled="
          disabled ||
          !confirmDeleteActiveCompany
        "
        @click="requestDeleteCompany"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M3 6h18" />
          <path d="M8 6V4h8v2" />
          <path d="m5 6 1 14h12l1-14" />
          <path d="M10 10v6" />
          <path d="M14 10v6" />
        </svg>

        <span>削除</span>
      </button>
    </div>

    <!-- 2行目 -->
    <div class="location-address-row">

      <!-- 住所1 -->
      <div class="location-field location-address">
        <label class="location-label">
          住所1
        </label>

        <div class="location-input-group">
          <input
            class="location-input"
            type="text"
            maxlength="255"
            aria-label="住所1"
            :value="fields.address1"
            :disabled="disabled"
            @input="addressInput"
          />

          <button
            class="location-icon-button"
            type="button"
            title="住所から郵便番号検索"
            aria-label="住所から郵便番号検索"
            :disabled="disabled || searching"
            @click="lookupAddress"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
          </button>

          <button
            class="location-icon-button"
            type="button"
            title="地図を表示"
            aria-label="地図を表示"
            :disabled="!fields.address1"
            @click="openMap"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
          </button>
        </div>
      </div>

      <!-- TEL -->
      <div class="location-field location-telephone">
        <label class="location-label">
          TEL
        </label>

        <div class="location-input-group">
          <input
            class="location-input"
            type="tel"
            maxlength="50"
            aria-label="TEL"
            :value="fields.tel"
            :disabled="disabled"
            @input="updateInput('tel', $event)"
          />

          <button
            class="location-icon-button"
            type="button"
            title="電話番号検索"
            aria-label="電話番号検索"
            :disabled="!fields.tel"
            @click="searchTelephone"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
          </button>
        </div>
      </div>

      <!-- FAX -->
      <div class="location-field location-fax">
        <label class="location-label">
          FAX
        </label>

        <input
          class="location-input"
          type="tel"
          maxlength="50"
          aria-label="FAX"
          :value="fields.fax"
          :disabled="disabled"
          @input="updateInput('fax', $event)"
        />
      </div>
    </div>

    <!-- 3行目 -->
    <div class="location-address-row location-address-row-second">

      <!-- 住所2 -->
      <div class="location-field location-address">
        <label class="location-label">
          住所2
        </label>

        <input
          class="location-input"
          type="text"
          maxlength="255"
          aria-label="住所2"
          :value="fields.address2"
          :disabled="disabled"
          @input="updateInput('address2', $event)"
        />
      </div>

      <!-- URL -->
      <div class="location-field location-url">
        <label class="location-label">
          URL
        </label>

        <div class="location-input-group">
          <input
            class="location-input"
            type="text"
            maxlength="4096"
            aria-label="URL"
            :value="fields.url"
            :disabled="disabled"
            @input="updateInput('url', $event)"
          />

          <button
            class="location-icon-button"
            type="button"
            title="Webサイトを開く"
            aria-label="Webサイトを開く"
            :disabled="!websiteUrl"
            @click="openWebsite"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M13 5h6v6" />
              <path d="m19 5-9 9" />
              <path d="M19 13v6H5V5h6" />
            </svg>
          </button>
        </div>
      </div>
    </div>

    <!-- 郵便番号候補モーダル -->
    <Teleport to="body">
      <div
        v-if="postalCandidates.length > 0"
        class="location-modal-overlay"
        @click.self="cancelSearch"
        @keydown.esc="cancelSearch"
      >
        <section
          class="location-modal location-candidate-modal"
          role="dialog"
          aria-modal="true"
          aria-label="住所・郵便番号候補"
        >
          <header class="location-modal-header">
            <span>住所・郵便番号候補</span>

            <button
              class="location-modal-close"
              type="button"
              aria-label="閉じる"
              @click="cancelSearch"
            >
              ×
            </button>
          </header>

          <div class="location-candidate-list">
            <button
              v-for="(item, index) in postalCandidates"
              :key="index"
              class="location-candidate-item"
              type="button"
              :disabled="disabled"
              @click="applyPostalCandidate(item)"
            >
              <span class="location-candidate-postal">
                {{ formatPostalCode(item.postal_code) }}
              </span>

              <span class="location-candidate-address">
                {{ item.address }}
              </span>
            </button>
          </div>

          <footer class="location-modal-footer">
            <button
              class="location-cancel-button"
              type="button"
              @click="cancelSearch"
            >
              キャンセル
            </button>
          </footer>
        </section>
      </div>
    </Teleport>

    <!-- 独自地区選択モーダル -->
    <Teleport to="body">
      <div
        v-if="districtCandidates.length > 0"
        class="location-modal-overlay"
        @click.self="cancelSearch"
        @keydown.esc="cancelSearch"
      >
        <section
          class="location-modal"
          role="dialog"
          aria-modal="true"
          aria-label="区・市町村の選択"
        >
          <header class="location-modal-header">
            <span>区・市町村の選択</span>

            <button
              class="location-modal-close"
              type="button"
              aria-label="閉じる"
              @click="cancelSearch"
            >
              ×
            </button>
          </header>

          <div class="location-modal-body">
            該当する地区を選択してください。
          </div>

          <div class="location-candidate-list">
            <button
              v-for="item in districtCandidates"
              :key="item.id"
              class="location-candidate-item"
              type="button"
              :disabled="disabled"
              @click="applyCity(item)"
            >
              <span>
                {{ cityLabel(item) }}
              </span>

              <span class="location-district-area">
                {{
                  masters.areas.find(
                    area =>
                      toId(area.id) ===
                      toId(item.sales_area_id)
                  )?.name || "未振分"
                }}
              </span>
            </button>
          </div>

          <footer class="location-modal-footer">
            <button
              class="location-cancel-button"
              type="button"
              @click="cancelSearch"
            >
              キャンセル
            </button>
          </footer>
        </section>
      </div>
    </Teleport>

    <!-- メッセージ・確認モーダル -->
    <Teleport to="body">
      <div
        v-if="dialogMessage"
        class="location-modal-overlay"
        @click.self="closeDialog"
        @keydown.esc="closeDialog"
      >
        <section
          class="location-modal"
          role="dialog"
          aria-modal="true"
          :aria-label="dialogTitle"
        >
          <header class="location-modal-header">
            <span>{{ dialogTitle }}</span>

            <button
              class="location-modal-close"
              type="button"
              aria-label="閉じる"
              @click="closeDialog"
            >
              ×
            </button>
          </header>

          <div class="location-modal-body">
            {{ dialogMessage }}
          </div>

          <footer class="location-modal-footer">
            <button
              v-if="dialogAction"
              class="location-cancel-button"
              type="button"
              @click="closeDialog"
            >
              キャンセル
            </button>

            <button
              class="location-confirm-button"
              type="button"
              @click="acceptDialog"
            >
              {{ dialogAction ? "変更する" : "OK" }}
            </button>
          </footer>
        </section>
      </div>
    </Teleport>
  </section>
</template>
