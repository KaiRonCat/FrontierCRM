<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import {
  Building2,
  MapPin,
  Users,
  Plus,
  Minus,
  Save,
  Trash2,
  Check,
  Grip,
  ArrowRight,
} from "@lucide/vue";

import {
  getSalesAreas,
  createSalesArea,
  updateSalesArea,
  toggleSalesArea,
  reorderSalesAreas,
  updateSalesAreaUser,
  updateSalesAreaCities,
  deleteSalesArea,
  toggleCityEnabled,
  createChildCity,
  deleteChildCity,
  getCityUsage,
  updatePrefectureSettings,
} from "../../../data/adminApi";

import PrefSettings from "./components/PrefSettings.vue";
import "./SalesArea.css";

// ========================================
// 型定義
// ========================================

type Prefecture = {
  code: string;
  name: string;
  visible: boolean;
  sort_order: number;
};

type SalesArea = {
  id: string;
  prefecture_code: string;
  name: string;
  memo: string | null;
  enabled: boolean;
  user_id: string;
  sort_order: number;
};

type City = {
  id: string;
  prefecture_code: string;
  base_city_code: string;
  city_code: string;
  name: string;
  sales_area_id: string;
  enabled: boolean;
};

type Staff = {
  id: string;
  code: string;
  name: string;
  branch: string;
  enabled: boolean;
  is_employee: boolean;
};

type SalesAreaData = {
  prefectures: Prefecture[];
  areas: SalesArea[];
  cities: City[];
  staff: Staff[];
};

// ========================================
// 基本データ
// ========================================

const prefectures = ref<Prefecture[]>([]);
const salesAreas = ref<SalesArea[]>([]);
const cities = ref<City[]>([]);
const staff = ref<Staff[]>([]);

const visibleCodes = ref<string[]>([]);
const prefectureOrder = ref<string[]>([]);

const selectedPrefectureCode = ref("");
const selectedAreaId = ref("");

const selectedCityIds = ref<string[]>([]);
const expandedCityIds = ref<string[]>([]);

const childInputCityId = ref("");
const newCityName = ref("");

const areaName = ref("");
const newAreaMode = ref(false);

const draggingAreaId = ref("");
const showAllStaff = ref(false);

const loading = ref(false);
const saving = ref(false);

const errorMessage = ref("");

// ========================================
// データ変換
// ========================================

function normalizeArea(area: SalesArea): SalesArea {
  return {
    ...area,
    id: String(area.id),
    prefecture_code: String(area.prefecture_code),
    user_id: String(area.user_id ?? ""),
    memo: area.memo ?? null,
    enabled: area.enabled === true,
    sort_order: Number(area.sort_order ?? 0),
  };
}

function normalizeCity(city: City): City {
  return {
    ...city,
    id: String(city.id),
    prefecture_code: String(city.prefecture_code),
    base_city_code: String(city.base_city_code ?? ""),
    city_code: String(city.city_code ?? ""),
    sales_area_id: String(city.sales_area_id ?? ""),
    enabled: city.enabled === true,
  };
}

function normalizeStaff(person: Staff): Staff {
  return {
    ...person,
    id: String(person.id),
    code: String(person.code ?? ""),
    branch: String(person.branch ?? "").trim(),
    enabled: person.enabled === true,
    is_employee: person.is_employee === true,
  };
}

function showError(error: unknown) {
  console.error(error);

  errorMessage.value =
    error instanceof Error
      ? error.message
      : "処理に失敗しました。";
}

// ========================================
// 表示データ
// ========================================

const filteredAreas = computed(() =>
  salesAreas.value
    .filter(
      (area) =>
        area.prefecture_code ===
        selectedPrefectureCode.value
    )
    .sort(
      (a, b) =>
        a.sort_order - b.sort_order ||
        a.name.localeCompare(b.name, "ja")
    )
);

const filteredCities = computed(() =>
  cities.value
    .filter(
      (city) =>
        city.prefecture_code ===
        selectedPrefectureCode.value
    )
    .sort((a, b) =>
      a.city_code.localeCompare(b.city_code)
    )
);

const rootCities = computed(() =>
  filteredCities.value.filter(
    (city) =>
      city.city_code === city.base_city_code
  )
);

const selectedArea = computed(() =>
  filteredAreas.value.find(
    (area) => area.id === selectedAreaId.value
  )
);

const assignedCityIds = computed(() => {
  if (!selectedAreaId.value) return [];

  return filteredCities.value
    .filter(
      (city) =>
        city.sales_area_id === selectedAreaId.value
    )
    .map((city) => city.id);
});

const assignmentChanged = computed(() => {
  const original = [...assignedCityIds.value].sort();
  const current = [...selectedCityIds.value].sort();

  return (
    JSON.stringify(original) !==
    JSON.stringify(current)
  );
});

const staffBranchesByPrefecture: Record<string, string[]> = {
  "43": ["本社", "熊本営業所"],
  "45": ["宮崎営業所"],
  "46": ["鹿児島営業所"],
};

const staffOptions = computed(() => {
  const branches =
    staffBranchesByPrefecture[
      selectedPrefectureCode.value
    ];

  return staff.value.filter((person) => {
    if (
      person.id === selectedArea.value?.user_id
    ) {
      return true;
    }

    if (!person.enabled || !person.is_employee) {
      return false;
    }

    if (showAllStaff.value || !branches) {
      return true;
    }

    return branches.some((branch) =>
      person.branch.includes(branch)
    );
  });
});

function cityChildren(city: City): City[] {
  return filteredCities.value.filter(
    (item) =>
      item.base_city_code === city.base_city_code &&
      item.city_code !== item.base_city_code
  );
}

function hasChildren(city: City): boolean {
  return cityChildren(city).length > 0;
}

function areaCityCount(area: SalesArea): number {
  return filteredCities.value.filter(
    (city) => city.sales_area_id === area.id
  ).length;
}

function areaLabel(city: City): string {
  if (!city.sales_area_id) return "";

  return (
    salesAreas.value.find(
      (area) => area.id === city.sales_area_id
    )?.name ?? ""
  );
}

function assignedElsewhere(city: City): boolean {
  return Boolean(
    city.sales_area_id &&
    city.sales_area_id !== selectedAreaId.value
  );
}

function citySelected(city: City): boolean {
  return selectedCityIds.value.includes(city.id);
}

function canSelectCity(city: City): boolean {
  if (
    loading.value ||
    saving.value ||
    !selectedArea.value?.enabled ||
    assignedElsewhere(city) ||
    hasChildren(city)
  ) {
    return false;
  }

  return (
    city.enabled ||
    city.sales_area_id === selectedAreaId.value
  );
}

// ========================================
// データ取得
// ========================================

async function loadData() {
  loading.value = true;
  errorMessage.value = "";

  try {
    const data =
      await getSalesAreas<SalesAreaData>();

    prefectures.value = data.prefectures.map(
      (item) => ({
        ...item,
        code: String(item.code),
      })
    );

    salesAreas.value =
      data.areas.map(normalizeArea);

    cities.value =
      data.cities.map(normalizeCity);

    staff.value =
      data.staff.map(normalizeStaff);

    visibleCodes.value = prefectures.value
      .filter((item) => item.visible)
      .map((item) => item.code);

    prefectureOrder.value = [
      ...prefectures.value,
    ]
      .sort(
        (a, b) =>
          a.sort_order - b.sort_order
      )
      .map((item) => item.code);

    if (
      !visibleCodes.value.includes(
        selectedPrefectureCode.value
      )
    ) {
      selectedPrefectureCode.value =
        prefectureOrder.value.find((code) =>
          visibleCodes.value.includes(code)
        ) ?? "";
    }

    if (
      selectedAreaId.value &&
      !selectedArea.value
    ) {
      selectedAreaId.value = "";
    }

    selectedCityIds.value = [
      ...assignedCityIds.value,
    ];

    if (selectedArea.value) {
      areaName.value = selectedArea.value.name;
    }
  } catch (error) {
    showError(error);
  } finally {
    loading.value = false;
  }
}

// ========================================
// 共通更新処理
// ========================================

async function runAction(
  action: () => Promise<void>
) {
  if (saving.value || loading.value) return;

  saving.value = true;
  errorMessage.value = "";

  try {
    await action();
  } catch (error) {
    showError(error);
  } finally {
    saving.value = false;
  }
}

function confirmDiscard(): boolean {
  if (!assignmentChanged.value) return true;

  return window.confirm(
    "未反映の振分があります。破棄してよろしいですか？"
  );
}

// ========================================
// 都道府県設定
// ========================================

function changePrefecture(code: string) {
  if (saving.value || loading.value) return;
  if (!confirmDiscard()) return;

  selectedPrefectureCode.value = code;
  selectedAreaId.value = "";
  selectedCityIds.value = [];
  expandedCityIds.value = [];

  childInputCityId.value = "";
  newCityName.value = "";

  areaName.value = "";
  newAreaMode.value = false;
  showAllStaff.value = false;
}

async function handleSavePrefSettings(settings: {
  visibleCodes: string[];
  prefectureOrder: string[];
}) {
  if (!confirmDiscard()) return;

  await runAction(async () => {
    await updatePrefectureSettings(
      settings.prefectureOrder.map(
        (code, index) => ({
          code,
          visible:
            settings.visibleCodes.includes(code),
          sort_order: index,
        })
      )
    );

    await loadData();
  });
}

// ========================================
// 営業エリア選択・新規登録
// ========================================

function selectArea(area: SalesArea) {
  if (saving.value || loading.value) return;
  if (selectedAreaId.value === area.id) return;
  if (!confirmDiscard()) return;

  selectedAreaId.value = area.id;
  areaName.value = area.name;
  newAreaMode.value = false;

  selectedCityIds.value = [
    ...assignedCityIds.value,
  ];
}

function startNewArea() {
  if (saving.value || loading.value) return;
  if (!confirmDiscard()) return;

  selectedAreaId.value = "";
  selectedCityIds.value = [];

  areaName.value = "";
  newAreaMode.value = true;
}

async function saveArea() {
  const name = areaName.value.trim();

  if (!name || !selectedPrefectureCode.value) {
    return;
  }

  await runAction(async () => {
    if (newAreaMode.value) {
      const result =
        await createSalesArea<{
          area: SalesArea;
        }>({
          prefecture_code:
            selectedPrefectureCode.value,
          name,
        });

      const area = normalizeArea(result.area);

      salesAreas.value.push(area);

      selectedAreaId.value = area.id;
      selectedCityIds.value = [];
      newAreaMode.value = false;
      areaName.value = area.name;
    } else if (selectedArea.value) {
      const area = selectedArea.value;

      const result =
        await updateSalesArea<{
          area: SalesArea;
        }>(area.id, {
          name,
          memo: area.memo,
        });

      Object.assign(
        area,
        normalizeArea(result.area)
      );

      areaName.value = area.name;
    }
  });
}

// ========================================
// 営業エリア削除
// ========================================

async function removeArea(area: SalesArea) {
  if (!confirmDiscard()) return;

  if (
    !window.confirm(
      `${area.name}を削除します。\n` +
      "所属する市町村・独自地区は未振分に戻ります。\n" +
      "よろしいですか？"
    )
  ) {
    return;
  }

  await runAction(async () => {
    await deleteSalesArea(area.id);

    if (selectedAreaId.value === area.id) {
      selectedAreaId.value = "";
      selectedCityIds.value = [];
      areaName.value = "";
    }

    await loadData();
  });
}

// ========================================
// 営業エリア有効・無効
// ========================================

async function changeAreaEnabled(area: SalesArea) {
  if (!confirmDiscard()) return;

  await runAction(async () => {
    const result =
      await toggleSalesArea<{
        area: SalesArea;
      }>(area.id, !area.enabled);

    Object.assign(
      area,
      normalizeArea(result.area)
    );

    selectedCityIds.value = [
      ...assignedCityIds.value,
    ];
  });
}

// ========================================
// 営業エリア並び替え
// ========================================

function startAreaDrag(
  area: SalesArea,
  event: DragEvent
) {
  if (saving.value || loading.value) {
    event.preventDefault();
    return;
  }

  draggingAreaId.value = area.id;

  event.dataTransfer?.setData(
    "text/plain",
    area.id
  );

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
  }
}

async function dropArea(target: SalesArea) {
  const sourceId = draggingAreaId.value;
  draggingAreaId.value = "";

  if (!sourceId || sourceId === target.id) {
    return;
  }

  const areas = [...filteredAreas.value];

  const fromIndex = areas.findIndex(
    (area) => area.id === sourceId
  );

  const toIndex = areas.findIndex(
    (area) => area.id === target.id
  );

  if (fromIndex < 0 || toIndex < 0) return;

  const [moved] = areas.splice(fromIndex, 1);

  if (!moved) return;

  areas.splice(toIndex, 0, moved);

  await runAction(async () => {
    await reorderSalesAreas(
      areas.map((area) => area.id)
    );

    areas.forEach((area, index) => {
      area.sort_order = index;
    });
  });
}

// ========================================
// 市町村の振分選択
// ========================================

function toggleCitySelection(city: City) {
  if (!canSelectCity(city)) return;

  if (citySelected(city)) {
    selectedCityIds.value =
      selectedCityIds.value.filter(
        (id) => id !== city.id
      );
  } else {
    selectedCityIds.value.push(city.id);
  }
}

async function applyAssignment() {
  const area = selectedArea.value;

  if (!area || !assignmentChanged.value) {
    return;
  }

  await runAction(async () => {
    await updateSalesAreaCities(
      area.id,
      [...selectedCityIds.value]
    );

    await loadData();
  });
}

// ========================================
// 独自地区の表示・追加
// ========================================

function isExpanded(city: City): boolean {
  return expandedCityIds.value.includes(city.id);
}

function toggleCityExpand(city: City) {
  if (isExpanded(city)) {
    expandedCityIds.value =
      expandedCityIds.value.filter(
        (id) => id !== city.id
      );

    if (childInputCityId.value === city.id) {
      childInputCityId.value = "";
      newCityName.value = "";
    }
  } else {
    expandedCityIds.value.push(city.id);
  }
}

function startChildInput(city: City) {
  if (saving.value || loading.value) return;

  if (!isExpanded(city)) {
    expandedCityIds.value.push(city.id);
  }

  childInputCityId.value = city.id;
  newCityName.value = "";
}

async function saveChildCity(city: City) {
  const name = newCityName.value.trim();

  if (!name) return;
  if (!confirmDiscard()) return;

  if (
    !hasChildren(city) &&
    city.sales_area_id &&
    !window.confirm(
      `${city.name}を分割すると、` +
      "現在の営業エリア割当が解除されます。\n" +
      "よろしいですか？"
    )
  ) {
    return;
  }

  await runAction(async () => {
    await createChildCity(city.id, name);

    newCityName.value = "";
    childInputCityId.value = "";

    await loadData();
  });
}

// ========================================
// 独自地区削除
// ========================================

async function removeChildCity(city: City) {
  if (!confirmDiscard()) return;

  await runAction(async () => {
    const result =
      await getCityUsage<{
        usage_count: number;
      }>(city.id);

    const count = result.usage_count;

    const message =
      `${city.name}を削除します。\n` +
      (
        count > 0
          ? `所属する会社${count}件は元の市町村に戻り、` +
            "営業エリアは未振分になります。\n"
          : ""
      ) +
      "よろしいですか？";

    if (!window.confirm(message)) return;

    await deleteChildCity(city.id);

    await loadData();
  });
}

// ========================================
// 市町村有効・無効
// ========================================

async function changeCityEnabled(city: City) {
  if (hasChildren(city)) return;

  await runAction(async () => {
    await toggleCityEnabled(
      city.id,
      !city.enabled
    );

    city.enabled = !city.enabled;

    if (
      !city.enabled &&
      !city.sales_area_id
    ) {
      selectedCityIds.value =
        selectedCityIds.value.filter(
          (id) => id !== city.id
        );
    }
  });
}

// ========================================
// 営業エリア担当者
// ========================================

async function changeAreaUser(
  area: SalesArea,
  event: Event
) {
  const target =
    event.target as HTMLSelectElement;

  const userId = target.value;

  await runAction(async () => {
    const result =
      await updateSalesAreaUser<{
        area: SalesArea;
      }>(
        area.id,
        userId || null
      );

    Object.assign(
      area,
      normalizeArea(result.area)
    );
  });

  target.value = area.user_id;
}

// ========================================
// 初期化
// ========================================

onMounted(loadData);
</script>

<template>
  <section class="sales-area-page">
    <div
      v-if="errorMessage"
      class="sales-area-error"
      role="alert"
    >
      {{ errorMessage }}
    </div>

    <div
      v-if="loading"
      class="sales-area-loading"
    >
      <span class="loading-spinner"></span>
      読み込み中...
    </div>

    <!-- 都道府県選択 -->

    <div
      class="sales-prefecture-wrapper"
      :inert="saving || loading"
    >
      <PrefSettings
        :prefectures="prefectures"
        :model-value="selectedPrefectureCode"
        :visible-codes="visibleCodes"
        :prefecture-order="prefectureOrder"
        @update:model-value="changePrefecture"
        @save-settings="handleSavePrefSettings"
      />
    </div>

    <div class="sales-area-columns">

      <!-- 左：市町村・独自地区 -->

      <section class="area-column city-column">
        <header class="column-heading">
          <div class="column-heading-title">
            <span class="section-icon">
              <Building2
                :size="18"
                :stroke-width="1.7"
              />
            </span>

            <h2>区・市町村</h2>
          </div>

          <span>{{ rootCities.length }}件</span>
        </header>

        <div class="city-list-heading">
          <span>区・市町村名</span>
          <span>振分済みエリア</span>
          <span>選択</span>
        </div>

        <div class="city-list">
          <div
            v-for="city in rootCities"
            :key="city.id"
            class="city-tree-item"
          >
            <div
              class="city-row"
              :class="{
                'assigned-other':
                  assignedElsewhere(city),
                'city-selected':
                  citySelected(city),
                'split-parent':
                  hasChildren(city),
                'city-disabled':
                  !city.enabled &&
                  !hasChildren(city)
              }"
            >
              <div class="city-name-cell">
                <button
                  type="button"
                  class="sales-icon-button expand-button"
                  :title="
                    isExpanded(city)
                      ? '地区を閉じる'
                      : '地区を表示・追加'
                  "
                  :disabled="saving || loading"
                  @click="
                    hasChildren(city)
                      ? toggleCityExpand(city)
                      : isExpanded(city)
                        ? toggleCityExpand(city)
                        : startChildInput(city)
                  "
                >
                  <Minus
                    v-if="isExpanded(city)"
                    :size="17"
                  />
                  <Plus
                    v-else
                    :size="17"
                  />
                </button>

                <span class="city-name">
                  {{ city.name }}
                </span>
              </div>

              <span
                class="city-area-name"
                :title="areaLabel(city)"
              >
                {{
                  hasChildren(city)
                    ? "地区分割済み"
                    : areaLabel(city) || "—"
                }}
              </span>

              <div class="city-actions">
                <button
                  v-if="!hasChildren(city)"
                  type="button"
                  class="city-check-button"
                  :class="{
                    checked: citySelected(city)
                  }"
                  :disabled="!canSelectCity(city)"
                  :title="
                    citySelected(city)
                      ? '振分を解除'
                      : '振分対象に選択'
                  "
                  :aria-pressed="citySelected(city)"
                  @click="toggleCitySelection(city)"
                >
                  <Check
                    v-if="citySelected(city)"
                    :size="17"
                    :stroke-width="2.5"
                  />
                </button>

                <label
                  v-if="!hasChildren(city)"
                  class="toggle-switch"
                  title="有効・無効"
                >
                  <input
                    type="checkbox"
                    :checked="city.enabled"
                    :disabled="saving || loading"
                    @change="changeCityEnabled(city)"
                  />
                  <span class="toggle-slider"></span>
                </label>
              </div>
            </div>

            <!-- 独自地区 -->

            <div
              v-if="isExpanded(city)"
              class="city-children"
            >
              <div
                v-for="child in cityChildren(city)"
                :key="child.id"
                class="city-row child-row"
                :class="{
                  'assigned-other':
                    assignedElsewhere(child),
                  'city-selected':
                    citySelected(child),
                  'city-disabled':
                    !child.enabled
                }"
              >
                <div class="city-name-cell">
                  <span class="child-indent"></span>

                  <span class="city-name">
                    {{ child.name }}
                  </span>
                </div>

                <span
                  class="city-area-name"
                  :title="areaLabel(child)"
                >
                  {{ areaLabel(child) || "—" }}
                </span>

                <div class="city-actions">
                  <button
                    type="button"
                    class="city-check-button"
                    :class="{
                      checked: citySelected(child)
                    }"
                    :disabled="!canSelectCity(child)"
                    :aria-pressed="citySelected(child)"
                    :title="
                      citySelected(child)
                        ? '振分を解除'
                        : '振分対象に選択'
                    "
                    @click="toggleCitySelection(child)"
                  >
                    <Check
                      v-if="citySelected(child)"
                      :size="17"
                      :stroke-width="2.5"
                    />
                  </button>

                  <label
                    class="toggle-switch"
                    title="有効・無効"
                  >
                    <input
                      type="checkbox"
                      :checked="child.enabled"
                      :disabled="saving || loading"
                      @change="changeCityEnabled(child)"
                    />
                    <span class="toggle-slider"></span>
                  </label>

                  <button
                    type="button"
                    class="sales-icon-button danger-button"
                    title="独自地区を削除"
                    :disabled="saving || loading"
                    @click="removeChildCity(child)"
                  >
                    <Trash2
                      :size="17"
                      :stroke-width="1.7"
                    />
                  </button>
                </div>
              </div>

              <!-- 地区名入力 -->

              <div
                v-if="childInputCityId === city.id"
                class="child-input-row"
              >
                <input
                  v-model="newCityName"
                  type="text"
                  placeholder="地区名"
                  :disabled="saving || loading"
                  @keydown.enter.prevent="
                    saveChildCity(city)
                  "
                />

                <button
                  type="button"
                  class="sales-button primary-button"
                  :disabled="
                    saving ||
                    loading ||
                    !newCityName.trim()
                  "
                  @click="saveChildCity(city)"
                >
                  <Save :size="16" />
                  登録
                </button>

                <button
                  type="button"
                  class="sales-button"
                  :disabled="saving || loading"
                  @click="
                    childInputCityId = '';
                    newCityName = '';
                  "
                >
                  取消
                </button>
              </div>

              <button
                v-else
                type="button"
                class="add-child-button"
                :disabled="saving || loading"
                @click="startChildInput(city)"
              >
                <Plus :size="16" />
                地区追加
              </button>
            </div>
          </div>

          <p
            v-if="!rootCities.length && !loading"
            class="empty-message"
          >
            市町村がありません。
          </p>
        </div>
      </section>

      <!-- 中央：営業エリア -->

      <section class="area-column area-list-column">
        <header class="column-heading">
          <div class="column-heading-title">
            <span class="section-icon">
              <MapPin
                :size="18"
                :stroke-width="1.7"
              />
            </span>

            <h2>営業エリア</h2>
          </div>

          <button
            type="button"
            class="sales-button primary-button"
            :disabled="
              saving ||
              loading ||
              !selectedPrefectureCode
            "
            @click="startNewArea"
          >
            <Plus :size="17" />
            新規
          </button>
        </header>

        <div
          v-if="newAreaMode || selectedArea"
          class="area-edit-form"
        >
          <input
            v-model="areaName"
            type="text"
            placeholder="営業エリア名"
            :disabled="saving || loading"
            @keydown.enter.prevent="saveArea"
          />

          <button
            type="button"
            class="sales-button primary-button"
            :disabled="
              saving ||
              loading ||
              !areaName.trim()
            "
            @click="saveArea"
          >
            <Save :size="16" />
            保存
          </button>
        </div>

        <div class="area-list">
          <div
            v-for="area in filteredAreas"
            :key="area.id"
            class="sales-area-row"
            :class="{
              'area-selected':
                selectedAreaId === area.id,
              'area-disabled':
                !area.enabled,
              dragging:
                draggingAreaId === area.id
            }"
            :draggable="!saving && !loading"
            @dragstart="startAreaDrag(area, $event)"
            @dragover.prevent
            @drop.prevent="dropArea(area)"
            @dragend="draggingAreaId = ''"
          >
            <span class="area-drag-handle">
              <Grip :size="19" />
            </span>

            <button
              type="button"
              class="area-name-button"
              :disabled="saving || loading"
              @click="selectArea(area)"
            >
              {{ area.name }}
            </button>

            <span class="area-city-count">
              {{ areaCityCount(area) }}
            </span>

            <label
              class="toggle-switch"
              title="有効・無効"
            >
              <input
                type="checkbox"
                :checked="area.enabled"
                :disabled="saving || loading"
                @change="changeAreaEnabled(area)"
              />
              <span class="toggle-slider"></span>
            </label>

            <button
              type="button"
              class="sales-icon-button danger-button"
              title="営業エリアを削除"
              :disabled="saving || loading"
              @click="removeArea(area)"
            >
              <Trash2
                :size="17"
                :stroke-width="1.7"
              />
            </button>
          </div>

          <p
            v-if="!filteredAreas.length"
            class="empty-message"
          >
            営業エリアがありません。
          </p>
        </div>

        <!-- 振分反映 -->

        <div class="assignment-panel">
          <div class="assignment-count">
            <span>選択中の市町村・地区</span>

            <strong>
              {{ selectedCityIds.length }}件
            </strong>
          </div>

          <button
            type="button"
            class="sales-button assignment-button"
            :disabled="
              saving ||
              loading ||
              !selectedArea?.enabled ||
              !assignmentChanged
            "
            @click="applyAssignment"
          >
            <ArrowRight :size="19" />
            振分
          </button>

          <p
            v-if="assignmentChanged"
            class="assignment-pending"
          >
            未反映の変更があります。
          </p>
        </div>
      </section>

      <!-- 右：営業エリア担当者 -->

      <section class="area-column staff-column">
        <header class="column-heading">
          <div class="column-heading-title">
            <span class="section-icon">
              <Users
                :size="18"
                :stroke-width="1.7"
              />
            </span>

            <h2>担当者</h2>
          </div>
        </header>

        <label class="all-staff-option">
          <input
            v-model="showAllStaff"
            type="checkbox"
            :disabled="saving || loading"
          />
          全営業所の担当者を表示
        </label>

        <div class="staff-list">
          <div
            v-for="area in filteredAreas"
            :key="area.id"
            class="area-staff-row"
            :class="{
              'area-selected':
                selectedAreaId === area.id
            }"
          >
            <button
              type="button"
              class="staff-area-name"
              :disabled="saving || loading"
              @click="selectArea(area)"
            >
              {{ area.name }}
            </button>

            <select
              :value="area.user_id"
              :disabled="saving || loading"
              @change="changeAreaUser(area, $event)"
            >
              <option value="">
                未設定
              </option>

              <option
                v-if="
                  area.user_id &&
                  !staffOptions.some(
                    (person) =>
                      person.id === area.user_id
                  )
                "
                :value="area.user_id"
              >
                {{
                  staff.find(
                    (person) =>
                      person.id === area.user_id
                  )?.name ?? "登録済み担当者"
                }}
              </option>

              <option
                v-for="person in staffOptions"
                :key="person.id"
                :value="person.id"
                :disabled="
                  !person.enabled ||
                  !person.is_employee
                "
              >
                {{ person.name }}
              </option>
            </select>
          </div>
        </div>

        <p
          v-if="!filteredAreas.length"
          class="empty-message"
        >
          営業エリアを登録してください。
        </p>
      </section>
    </div>
  </section>
</template>
