<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";

// Lucideアイコン

import {
  Building2, // 区・市町村
  Plus,      // 地区を開く
  Minus,     // 地区を閉じる
  Save,      // 保存
  Trash2,    // 削除
  Check,     // 選択
  Unlink,    // 解除
} from "@lucide/vue";

import {
  getSalesAreas,
  createSalesArea,
  updateSalesArea,
  toggleSalesArea,
  reorderSalesAreas,
  updateCityArea,
  toggleCityEnabled,
  updateCityUser,
  createChildCity as createChildCityApi,
  getCityUsage,
  deleteChildCity as deleteChildCityApi,
  updatePrefectureSettings,
} from "../../../data/adminApi";

import PrefSettings from "./components/PrefSettings.vue";
import AreaList from "./components/AreaList.vue";
import "./SalesArea.css";

// ========================================
// 型定義
// ========================================

type Prefecture = {
  code: string;
  name: string;
};

type PrefectureRow = Prefecture & {
  visible: boolean;
  sort_order: number;
};

type SalesArea = {
  id: string;
  prefecture_code: string;
  name: string;
  memo?: string;
  enabled: boolean;
  sort_order?: number;
};

type City = {
  id: string;
  parent_id: string | null;
  prefecture_code: string;
  base_city_code: string;
  name: string;
  sales_area_id: string;
  user_id: string;
  enabled: boolean;
};

type Staff = {
  id: string;
  code?: string;
  name: string;
  branch: string;
  enabled: boolean;
  deleted?: boolean;
};

type ApiSalesArea = Omit<SalesArea, "memo"> & {
  memo?: string | null;
};

type ApiCity = Omit<City, "sales_area_id" | "user_id"> & {
  sales_area_id: string | null;
  user_id: string | null;
};

type ApiStaff = Omit<Staff, "code" | "branch"> & {
  code?: string | number | null;
  name_short?: string;
  branch?: string | null;
  is_employee?: boolean;
};

type SalesAreaData = {
  areas: ApiSalesArea[];
  prefectures: PrefectureRow[];
  cities: ApiCity[];
  staff: ApiStaff[];
};

// ========================================
// 基本データ・状態
// ========================================

const prefectures = ref<Prefecture[]>([]);
const salesAreas = ref<SalesArea[]>([]);
const cities = ref<City[]>([]);
const staff = ref<Staff[]>([]);

const selectedPrefectureCode = ref("");
const selectedAreaId = ref("");
const selectedCityId = ref("");

const newAreaName = ref("");
const newCityName = ref("");

const editingAreaId = ref("");
const editingAreaName = ref("");

const loading = ref(false);
const saving = ref(false);
const errorMessage = ref("");

const expandedCityId = ref("");

// ========================================
// APIデータ変換
// ========================================

function normalizeArea(area: ApiSalesArea): SalesArea {
  return {
    id: String(area.id),
    prefecture_code: String(area.prefecture_code),
    name: area.name,
    memo: area.memo ?? undefined,
    enabled: area.enabled === true,
    sort_order: Number(area.sort_order ?? 0),
  };
}

function normalizeCity(city: ApiCity): City {
  return {
    id: String(city.id),
    parent_id: city.parent_id
      ? String(city.parent_id)
      : null,
    prefecture_code: String(city.prefecture_code),
    base_city_code: String(city.base_city_code ?? ""),
    name: city.name,
    sales_area_id: city.sales_area_id
      ? String(city.sales_area_id)
      : "",
    user_id: city.user_id
      ? String(city.user_id)
      : "",
    enabled: city.enabled === true,
  };
}

function normalizeStaff(person: ApiStaff): Staff {
  return {
    id: String(person.id),
    code: String(person.code ?? ""),
    name: person.name,
    branch: String(person.branch ?? "").trim(),
    enabled: person.enabled === true,
    deleted: person.deleted === true,
  };
}

function showError(error: unknown, fallback: string) {
  console.error(error);

  errorMessage.value =
    error instanceof Error && error.message
      ? error.message
      : fallback;
}

// ========================================
// 都道府県共通設定
// ========================================

const visibleCodes = ref<string[]>([]);
const prefectureOrder = ref<string[]>([]);

// 都道府県の表示順を適用
function orderedPrefectures(): Prefecture[] {
  const byCode = new Map(
    prefectures.value.map((p) => [p.code, p])
  );

  const result = prefectureOrder.value
    .map((code) => byCode.get(code))
    .filter((p): p is Prefecture => Boolean(p));

  for (const prefecture of prefectures.value) {
    if (!prefectureOrder.value.includes(prefecture.code)) {
      result.push(prefecture);
    }
  }

  return result;
}

// 表示対象の都道府県
const visiblePrefectures = computed(() =>
  orderedPrefectures().filter((p) =>
    visibleCodes.value.includes(p.code)
  )
);

// 都道府県設定の保存
async function savePrefSettings(settings: {
  visibleCodes: string[];
  prefectureOrder: string[];
}) {
  saving.value = true;
  errorMessage.value = "";

  try {
    const validCodes = new Set(
      prefectures.value.map((p) => p.code)
    );

    const nextVisibleCodes = settings.visibleCodes.filter(
      (code) => validCodes.has(code)
    );

    const nextOrder = settings.prefectureOrder.filter(
      (code) => validCodes.has(code)
    );

    for (const prefecture of prefectures.value) {
      if (!nextOrder.includes(prefecture.code)) {
        nextOrder.push(prefecture.code);
      }
    }

    await updatePrefectureSettings<{ success: boolean }>(
      nextOrder.map((code, index) => ({
        code,
        visible: nextVisibleCodes.includes(code),
        sort_order: index,
      }))
    );

    visibleCodes.value = nextVisibleCodes;
    prefectureOrder.value = nextOrder;
  } catch (error) {
    showError(
      error,
      "都道府県設定を保存できませんでした。"
    );

    throw error;
  } finally {
    saving.value = false;
  }
}

// ========================================
// 市町村コード順
// ========================================

function compareCityCode(a: City, b: City) {
  const codeA = a.base_city_code?.trim() ?? "";
  const codeB = b.base_city_code?.trim() ?? "";

  if (!codeA && !codeB) {
    return a.name.localeCompare(b.name, "ja");
  }

  if (!codeA) return 1;
  if (!codeB) return -1;

  return (
    codeA.localeCompare(codeB, "ja", { numeric: true }) ||
    a.name.localeCompare(b.name, "ja")
  );
}

// ========================================
// 営業エリア・市町村の表示データ
// ========================================

// 選択中の都道府県に属する営業エリア
const filteredAreas = computed(() =>
  salesAreas.value
    .filter(
      (area) =>
        area.prefecture_code === selectedPrefectureCode.value
    )
    .sort((a, b) => {
      const orderA = a.sort_order ?? 9999;
      const orderB = b.sort_order ?? 9999;

      return (
        orderA - orderB ||
        a.name.localeCompare(b.name, "ja")
      );
    })
);

// 選択中の営業エリア
const selectedArea = computed(() =>
  filteredAreas.value.find(
    (area) => area.id === selectedAreaId.value
  )
);

// 選択中の営業エリアに所属する市町村と親市町村
const areaCities = computed(() => {
  if (!selectedAreaId.value) return [];

  const assignedCities = cities.value.filter(
    (city) =>
      city.prefecture_code === selectedPrefectureCode.value &&
      city.sales_area_id === selectedAreaId.value
  );

  const includedIds = new Set(
    assignedCities.map((city) => city.id)
  );

  for (const city of assignedCities) {
    let parentId = city.parent_id;

    while (parentId) {
      if (includedIds.has(parentId)) break;

      const parent = cities.value.find(
        (item) =>
          item.id === parentId &&
          item.prefecture_code === selectedPrefectureCode.value
      );

      if (!parent) break;

      includedIds.add(parent.id);
      parentId = parent.parent_id;
    }
  }

  return cities.value
    .filter((city) => includedIds.has(city.id))
    .sort(compareCityCode);
});

// 営業エリア未所属の市町村
const unassignedCities = computed(() =>
  cities.value
    .filter(
      (city) =>
        city.prefecture_code === selectedPrefectureCode.value &&
        !city.sales_area_id
    )
    .sort(compareCityCode)
);

// 選択中の市町村
const selectedCity = computed(() =>
  cities.value.find(
    (city) => city.id === selectedCityId.value
  )
);

// 営業エリアに表示する親市町村
const rootCities = computed(() =>
  areaCities.value.filter(
    (city) =>
      !city.parent_id ||
      !areaCities.value.some(
        (parent) => parent.id === city.parent_id
      )
  )
);

// 指定した市町村に属する地区
function cityChildren(parentId: string) {
  return areaCities.value.filter(
    (city) => city.parent_id === parentId
  );
}

// 担当者として選択可能な社員
const availableStaff = computed(() =>
  staff.value
    .filter(
      (person) =>
        person.enabled === true &&
        person.deleted !== true
    )
    .sort((a, b) => {
      const codeA = a.code?.trim() ?? "";
      const codeB = b.code?.trim() ?? "";

      if (!codeA && !codeB) return 0;
      if (!codeA) return 1;
      if (!codeB) return -1;

      return codeA.localeCompare(
        codeB,
        "ja",
        { numeric: true }
      );
    })
);

// 都道府県別の担当者候補
const staffBranchesByPrefecture: Record<string, string[]> = {
  "43": ["本社", "熊本営業所"],
  "45": ["宮崎営業所"],
  "46": ["鹿児島営業所"],
};

const showAllStaffValue = "__show_all_staff__";
const expandedStaffCityIds = ref(new Set<string>());

function canShowAllStaff(city: City) {
  return Boolean(staffBranchesByPrefecture[city.prefecture_code]) &&
    !expandedStaffCityIds.value.has(city.id);
}

function staffOptions(city: City) {
  const branches = staffBranchesByPrefecture[city.prefecture_code];
  const options = !branches || expandedStaffCityIds.value.has(city.id)
    ? [...availableStaff.value]
    : availableStaff.value.filter((person) =>
        branches.includes(person.branch) || person.id === city.user_id
      );

  // 現在の担当者は候補から外れていても表示する
  if (city.user_id && !options.some((person) => person.id === city.user_id)) {
    const assigned = staff.value.find((person) => person.id === city.user_id);
    if (assigned) {
      options.push(assigned);
    } else {
      options.push({ id: city.user_id, name: "登録済み担当者（情報なし）", branch: "", enabled: false });
    }
  }
  return options;
}

// 営業エリア名の取得
function getAreaName(areaId: string) {
  return (
    salesAreas.value.find((area) => area.id === areaId)?.name ??
    "不明な営業エリア"
  );
}

// ========================================
// 共通APIデータ取得
// ========================================

async function loadData() {
  loading.value = true;
  errorMessage.value = "";

  try {
    const data = await getSalesAreas<SalesAreaData>();

    salesAreas.value = data.areas.map(normalizeArea);
    cities.value = data.cities.map(normalizeCity);
    staff.value = data.staff.map(normalizeStaff);

    prefectures.value = data.prefectures.map((item) => ({
      code: String(item.code),
      name: item.name,
    }));

    visibleCodes.value = data.prefectures
      .filter((item) => item.visible === true)
      .map((item) => String(item.code));

    prefectureOrder.value = [...data.prefectures]
      .sort(
        (a, b) =>
          Number(a.sort_order) - Number(b.sort_order)
      )
      .map((item) => String(item.code));

    if (
      !visiblePrefectures.value.some(
        (p) => p.code === selectedPrefectureCode.value
      )
    ) {
      selectedPrefectureCode.value =
        visiblePrefectures.value[0]?.code ?? "";

      changePrefecture();
    }

    if (
      selectedAreaId.value &&
      !salesAreas.value.some(
        (area) => area.id === selectedAreaId.value
      )
    ) {
      selectedAreaId.value = "";
      selectedCityId.value = "";
      editingAreaId.value = "";
    }
  } catch (error) {
    showError(
      error,
      "営業エリア管理データを読み込めませんでした。"
    );
  } finally {
    loading.value = false;
  }
}

// ========================================
// 都道府県・営業エリア・市町村の選択
// ========================================

function changePrefecture() {
  expandedStaffCityIds.value.clear();
  selectedAreaId.value = "";
  selectedCityId.value = "";
  editingAreaId.value = "";
}

function selectCity(cityId: string) {
  selectedCityId.value = cityId;
}

// ========================================
// 営業エリア管理
// ========================================

// 営業エリアの編集対象を選択
function selectAreaForEdit(area: SalesArea) {
  selectedAreaId.value = area.id;
  selectedCityId.value = "";
  editingAreaId.value = area.id;
  editingAreaName.value = area.name;
  newAreaName.value = "";
}

// 新規営業エリアの入力状態にする
function startNewArea() {
  selectedAreaId.value = "";
  selectedCityId.value = "";
  editingAreaId.value = "";
  editingAreaName.value = "";
  newAreaName.value = "";
  errorMessage.value = "";
}

// 営業エリアの新規登録
async function createArea() {
  const name = newAreaName.value.trim();

  if (!name || !selectedPrefectureCode.value) return;

  if (filteredAreas.value.some((area) => area.name === name)) {
    errorMessage.value =
      "同じ名前の営業エリアが既に存在します。";
    return;
  }

  saving.value = true;
  errorMessage.value = "";

  try {
    const result = await createSalesArea<{
      area: ApiSalesArea;
    }>({
      prefecture_code: selectedPrefectureCode.value,
      name,
    });

    const area = normalizeArea(result.area);

    salesAreas.value.push(area);

    selectedAreaId.value = area.id;
    selectedCityId.value = "";
    editingAreaId.value = area.id;
    editingAreaName.value = area.name;
    newAreaName.value = "";
  } catch (error) {
    showError(
      error,
      "営業エリアを登録できませんでした。"
    );
  } finally {
    saving.value = false;
  }
}

// 営業エリア名の変更
async function saveArea(area: SalesArea) {
  const name = editingAreaName.value.trim();

  if (!name) {
    errorMessage.value = "営業エリア名を入力してください。";
    return;
  }

  if (
    filteredAreas.value.some(
      (item) => item.id !== area.id && item.name === name
    )
  ) {
    errorMessage.value =
      "同じ名前の営業エリアが既に存在します。";
    return;
  }

  saving.value = true;
  errorMessage.value = "";

  try {
    const result = await updateSalesArea<{
      area: ApiSalesArea;
    }>(area.id, {
      name,
      memo: area.memo ?? null,
    });

    Object.assign(area, normalizeArea(result.area));
  } catch (error) {
    showError(
      error,
      "営業エリア名を変更できませんでした。"
    );
  } finally {
    saving.value = false;
  }
}

// ドラッグによる営業エリアの並び替え
async function reorderArea(
  draggedArea: SalesArea,
  targetArea: SalesArea
) {
  if (draggedArea.id === targetArea.id) return;

  const areas = [...filteredAreas.value];

  const fromIndex = areas.findIndex(
    (item) => item.id === draggedArea.id
  );

  const toIndex = areas.findIndex(
    (item) => item.id === targetArea.id
  );

  if (fromIndex < 0 || toIndex < 0) return;

  const [movedArea] = areas.splice(fromIndex, 1);

  if (!movedArea) return;

  areas.splice(toIndex, 0, movedArea);

  saving.value = true;
  errorMessage.value = "";

  try {
    await reorderSalesAreas<{ success: boolean }>(
      areas.map((item) => item.id)
    );

    areas.forEach((item, index) => {
      item.sort_order = index;
    });
  } catch (error) {
    showError(
      error,
      "営業エリアの並び替えに失敗しました。"
    );
  } finally {
    saving.value = false;
  }
}

// 営業エリアの有効・無効切り替え
async function toggleArea(area: SalesArea) {
  errorMessage.value = "";

  try {
    const newEnabled = !area.enabled;

    await toggleSalesArea(area.id, newEnabled);

    area.enabled = newEnabled;
  } catch (error) {
    showError(
      error,
      "営業エリアを更新できませんでした。"
    );
  }
}

// ========================================
// 市町村・地区管理
// ========================================

// 子の地区を持つ市町村かどうか
function hasChildren(city: City) {
  return cities.value.some(
    (item) => item.parent_id === city.id
  );
}

// 市町村を別の営業エリアへ移動
async function addCityToArea(city: City) {
  if (!selectedAreaId.value) return;

  if (hasChildren(city)) {
    errorMessage.value =
      "地区を持つ市町村は営業エリアに割り当てできません。";
    return;
  }

  const targetAreaId = selectedAreaId.value;

  if (city.sales_area_id === targetAreaId) return;

  if (city.sales_area_id) {
    const oldAreaName = getAreaName(city.sales_area_id);

    const confirmed = window.confirm(
      `「${city.name}」は現在「${oldAreaName}」に所属しています。\n「${selectedArea.value?.name}」へ移動しますか？`
    );

    if (!confirmed) return;
  }

  errorMessage.value = "";

  try {
    await updateCityArea(city.id, targetAreaId);

    city.sales_area_id = targetAreaId;
    selectedCityId.value = city.id;
  } catch (error) {
    showError(
      error,
      "市町村を移動できませんでした。"
    );
  }
}

// 営業エリアから解除して未所属にする
async function removeCityFromArea(city: City) {
  if (!city.sales_area_id) return;

  if (hasChildren(city)) {
    errorMessage.value =
      "地区を持つ親市町村は営業エリアに所属できません。";
    return;
  }

  errorMessage.value = "";

  try {
    await updateCityArea(city.id, null);

    city.sales_area_id = "";
    selectedCityId.value = "";
  } catch (error) {
    showError(
      error,
      "営業エリアから解除できませんでした。"
    );
  }
}

// 市町村・地区の有効・無効切り替え
async function toggleCity(city: City) {
  if (hasChildren(city)) {
    errorMessage.value =
      "地区を持つ市町村の状態は変更できません。";
    return;
  }

  errorMessage.value = "";

  try {
    const newEnabled = !city.enabled;

    await toggleCityEnabled(city.id, newEnabled);

    city.enabled = newEnabled;
  } catch (error) {
    showError(
      error,
      "市町村の状態を更新できませんでした。"
    );
  }
}

// 選択した市町村の下に地区を追加
async function createChildCity() {
  const name = newCityName.value.trim();
  const parent = selectedCity.value;

  if (!name || !parent) return;

  if (parent.parent_id) {
    errorMessage.value =
      "地区の下に、さらに地区を作成することはできません。";
    return;
  }

  saving.value = true;
  errorMessage.value = "";

  try {
    const result = await createChildCityApi<{
      city: ApiCity;
    }>(parent.id, name);

    parent.sales_area_id = "";
    parent.enabled = false;

    cities.value.push(normalizeCity(result.city));

    newCityName.value = "";
  } catch (error) {
    showError(
      error,
      "地区を登録できませんでした。"
    );
  } finally {
    saving.value = false;
  }
}

// 子の地区を削除
async function deleteChildCity(city: City) {
  if (!city.parent_id) {
    errorMessage.value = "親の市町村は削除できません。";
    return;
  }

  if (hasChildren(city)) {
    errorMessage.value =
      "下位の地区があるため、この地区は削除できません。";
    return;
  }

  if (saving.value) return;

  saving.value = true;
  errorMessage.value = "";

  try {
    const result = await getCityUsage<{
      usage_count: number;
    }>(city.id);

    const usageCount = Number(result.usage_count);

    if (usageCount > 0) {
      window.alert(
        `「${city.name}」は会社情報で${usageCount}件使用されています。\n使用中のため削除できません。`
      );
      return;
    }

    const confirmed = window.confirm(
      `「${city.name}」を削除してよろしいですか？\nこの操作は取り消せません。`
    );

    if (!confirmed) return;

    await deleteChildCityApi<{ success: boolean }>(
      city.id
    );

    const parentId = city.parent_id;

    cities.value = cities.value.filter(
      (item) => item.id !== city.id
    );

    const parent = cities.value.find(
      (item) => item.id === parentId
    );

    if (parent && !hasChildren(parent)) {
      parent.enabled = true;
    }

    if (selectedCityId.value === city.id) {
      selectedCityId.value = "";
    }
  } catch (error) {
    showError(
      error,
      "地区の使用件数確認または削除に失敗しました。"
    );
  } finally {
    saving.value = false;
  }
}

// ========================================
// 担当者管理
// ========================================

async function assignUser(city: City, userId: string) {
  errorMessage.value = "";

  try {
    await updateCityUser(
      city.id,
      userId || null
    );

    city.user_id = userId;
  } catch (error) {
    showError(
      error,
      "担当者を更新できませんでした。"
    );
  }
}

// ========================================
// 画面固有の表示・操作
// ========================================

// 営業エリアの編集状態
const isEditingArea = computed(() =>
  Boolean(editingAreaId.value)
);

// 入力欄に表示する営業エリア名
const areaName = computed(() =>
  isEditingArea.value
    ? editingAreaName.value
    : newAreaName.value
);

// 未所属の市町村のうち、現在の営業エリアに表示されていないもの
const availableCities = computed(() =>
  unassignedCities.value.filter(
    (city) =>
      !areaCities.value.some(
        (areaCity) => areaCity.id === city.id
      )
  )
);

// 未所属一覧に表示する親市町村
const availableRootCities = computed(() =>
  availableCities.value.filter(
    (city) =>
      !city.parent_id ||
      !availableCities.value.some(
        (parent) => parent.id === city.parent_id
      )
  )
);

// 未所属一覧で指定した市町村に属する地区
function availableCityChildren(parentId: string) {
  return availableCities.value.filter(
    (city) => city.parent_id === parentId
  );
}

// 営業エリア名の入力値更新
function updateAreaName(value: string) {
  if (isEditingArea.value) {
    editingAreaName.value = value;
  } else {
    newAreaName.value = value;
  }
}

// 営業エリア選択
function handleSelectArea(area: SalesArea) {
  selectAreaForEdit(area);
}

// 営業エリアの新規登録・変更保存
async function handleSaveArea() {
  if (editingAreaId.value) {
    const area = salesAreas.value.find(
      (item) => item.id === editingAreaId.value
    );

    if (area) {
      await saveArea(area);
    }
  } else {
    await createArea();
  }
}

// 営業エリアの並び替え
function handleReorderArea(
  draggedArea: SalesArea,
  targetArea: SalesArea
) {
  void reorderArea(draggedArea, targetArea);
}

// 地区入力欄の開閉
function toggleChildInput(city: City) {
  if (city.parent_id) return;

  if (expandedCityId.value === city.id) {
    expandedCityId.value = "";
    newCityName.value = "";
    return;
  }

  expandedCityId.value = city.id;
  newCityName.value = "";
  selectCity(city.id);
}

// 地区の新規登録
async function handleCreateChild(city: City) {
  if (city.parent_id) return;

  selectCity(city.id);
  await createChildCity();

  if (!newCityName.value.trim()) {
    expandedCityId.value = "";
  }
}

// 担当者の割り当て
async function handleAssignUser(city: City, event: Event) {
  const target = event.target as HTMLSelectElement;
  if (target.value === showAllStaffValue) {
    expandedStaffCityIds.value.add(city.id);
    await nextTick();
    target.value = city.user_id || "";
    return;
  }
  await assignUser(city, target.value);
  target.value = city.user_id || "";
}

// 地区の削除
async function handleDeleteChild(city: City) {
  await deleteChildCity(city);
}

// 都道府県設定の保存
async function handleSavePrefSettings(settings: {
  visibleCodes: string[];
  prefectureOrder: string[];
}) {
  try {
    await savePrefSettings(settings);

    if (!visibleCodes.value.includes(selectedPrefectureCode.value)) {
      const nextCode =
        prefectureOrder.value.find((code) =>
          visibleCodes.value.includes(code)
        ) ?? "";

      selectedPrefectureCode.value = nextCode;
      changePrefecture();
    }
  } catch (error) {
    console.error(
      "都道府県設定の保存に失敗しました:",
      error
    );
  }
}

// ========================================
// 画面初期化
// ========================================

onMounted(async () => {
  await loadData();
});
</script>
<template>
  <section class="sales-area-page">
    <div v-if="errorMessage" class="sales-area-error">
      {{ errorMessage }}
    </div>

    <div v-if="loading" class="sales-area-loading">
      <span class="loading-spinner"></span>
      読み込み中...
    </div>

    <!-- 都道府県設定 -->
    <PrefSettings
      :prefectures="prefectures"
      :model-value="selectedPrefectureCode"
      :visible-codes="visibleCodes"
      :prefecture-order="prefectureOrder"
      @update:model-value="
        (value) => {
          selectedPrefectureCode = value;
          changePrefecture();
        }
      "
      @save-settings="handleSavePrefSettings"
    />

    <!-- 営業エリア・市町村の2カラム表示 -->
    <div class="sales-area-columns">
      <!-- 営業エリア一覧：内部スクロールなし -->
      <AreaList
        :areas="filteredAreas"
        :selected-area-id="selectedAreaId"
        :area-name="areaName"
        :is-editing="isEditingArea"
        :saving="saving"
        @select-area="handleSelectArea"
        @update:area-name="updateAreaName"
        @new-area="startNewArea"
        @save-area="handleSaveArea"
        @reorder-area="handleReorderArea"
        @toggle-area="toggleArea"
      />

      <!-- 区・市町村一覧 -->
      <section class="area-column">
        <div class="column-heading">
          <div class="column-heading-title">
            <span class="section-icon" aria-hidden="true">
              <!-- アイコン：区・市町村 -->
              <Building2 :size="18" :stroke-width="1.7" aria-hidden="true" />
            </span>
            <h2>区・市町村</h2>
          </div>
          <span>{{ areaCities.length }}件</span>
        </div>

        <p v-if="!selectedArea" class="empty-message">
          営業エリアを選択してください。
        </p>

        <template v-else>
          <!-- 上段：選択中の営業エリア -->
          <div class="city-section">
            <h3 class="city-section-title">所属する区・市町村</h3>

            <p v-if="!rootCities.length" class="empty-message">
              所属する市町村はありません。
            </p>

            <div
              v-for="city in rootCities"
              :key="city.id"
              class="city-tree-item"
            >
              <div
                class="city-row"
                :class="{
                  chosen: selectedCityId === city.id
                }"
              >
                <button
                  v-if="!city.parent_id"
                  type="button"
                  class="child-toggle-button"
                  :class="{ 'has-children': hasChildren(city) }"
                  :title="expandedCityId === city.id ? '地区を閉じる' : '地区を表示・追加'"
                  @click="toggleChildInput(city)"
                >
                  <!-- アイコン：地区入力欄の開閉 -->
                  <Minus v-if="expandedCityId === city.id" :size="18" aria-hidden="true" />
                  <Plus v-else :size="18" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  class="city-name"
                  @click="selectCity(city.id)"
                >
                  {{ city.name }}
                </button>

                <button
                  type="button"
                  class="city-action-button"
                  :disabled="hasChildren(city) || saving"
                  @click="removeCityFromArea(city)"
                >
                <!-- アイコン：解除 -->
                <Unlink 
                  :size="16" 
                  aria-hidden="true" 
                />
                  解除
                </button>

                <select
                  class="city-staff-select"
                  :value="city.user_id || ''"
                  :disabled="hasChildren(city) || saving"
                  @change="handleAssignUser(city, $event)"
                >
                  <option v-if="canShowAllStaff(city)" :value="showAllStaffValue">すべて</option>
                  <option value="">担当者未設定</option>
                  <option
                    v-for="person in staffOptions(city)"
                    :key="person.id"
                    :value="person.id"
                  >
                    {{ person.name }}
                  </option>
                </select>

                <label class="toggle-switch">
                  <input
                    type="checkbox"
                    :checked="city.enabled"
                    :disabled="hasChildren(city) || saving"
                    @change="toggleCity(city)"
                  />
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <!-- 地区の新規入力欄 -->
              <div
                v-if="expandedCityId === city.id && !city.parent_id"
                class="child-input-row"
              >
                <input
                  v-model="newCityName"
                  type="text"
                  placeholder="地区名を入力"
                  :disabled="saving"
                />
                <button
                  type="button"
                  :disabled="saving || !newCityName.trim()"
                  @click="handleCreateChild(city)"
                >
                <!-- アイコン：保存 -->
                <Save 
                  :size="16" 
                  aria-hidden="true"
                />
                  保存
                </button>
              </div>

              <!-- 所属する地区一覧 -->
              <div
                v-for="child in cityChildren(city.id)"
                :key="child.id"
                class="city-row child-row"
                :class="{
                  chosen: selectedCityId === child.id
                }"
              >
                <span class="child-toggle-spacer"></span>

                <button
                  type="button"
                  class="city-name"
                  @click="selectCity(child.id)"
                >
                  {{ child.name }}
                </button>

                <button
                  type="button"
                  class="city-action-button"
                  :disabled="saving"
                  @click="removeCityFromArea(child)"
                >
                <!-- アイコン：解除 -->
                <Unlink 
                  :size="16" 
                  aria-hidden="true" 
                />
                  解除
                </button>

                <select
                  class="city-staff-select"
                  :value="child.user_id || ''"
                  :disabled="saving"
                  @change="handleAssignUser(child, $event)"
                >
                  <option v-if="canShowAllStaff(child)" :value="showAllStaffValue">すべて</option>
                  <option value="">担当者未設定</option>
                  <option
                    v-for="person in staffOptions(child)"
                    :key="person.id"
                    :value="person.id"
                  >
                    {{ person.name }}
                  </option>
                </select>

                <button
                  type="button"
                  class="city-delete-button"
                  :disabled="saving"
                  @click="handleDeleteChild(child)"
                >
                <!-- アイコン：削除 -->
                <Trash2 
                  :size="16" 
                  aria-hidden="true" 
                />
                  削除
                </button>

                <label class="toggle-switch">
                  <input
                    type="checkbox"
                    :checked="child.enabled"
                    :disabled="saving"
                    @change="toggleCity(child)"
                  />
                  <span class="toggle-slider"></span>
                </label>
              </div>
            </div>
          </div>

          <!-- 下段：未所属だけ -->
          <div class="city-section lower-city-section">
            <h3 class="city-section-title">未所属の区・市町村</h3>

            <p v-if="!availableCities.length" class="empty-message">
              未所属の市町村はありません。
            </p>

            <div
              v-for="city in availableRootCities"
              :key="city.id"
              class="city-tree-item"
            >
              <div class="city-row">
                <button
                  v-if="hasChildren(city)"
                  type="button"
                  class="child-toggle-button"
                  :class="{ 'has-children': true }"
                  :title="expandedCityId === city.id ? '地区を閉じる' : '地区を表示・追加'"
                  @click="toggleChildInput(city)"
                >
                  <!-- アイコン：地区入力欄の開閉 -->
                  <Minus v-if="expandedCityId === city.id" :size="18" aria-hidden="true" />
                  <Plus v-else :size="18" aria-hidden="true" />
                </button>

                <span v-else class="child-toggle-spacer"></span>

                <button
                  type="button"
                  class="city-name"
                  @click="selectCity(city.id)"
                >
                  {{ city.name }}
                </button>

                <template v-if="!hasChildren(city)">
                  <button
                    type="button"
                    class="city-action-button"
                    :disabled="saving"
                    @click="addCityToArea(city)"
                  >
                  <!-- アイコン：選択 -->
                  <Check 
                    :size="16" 
                    aria-hidden="true" 
                  />
                    選択
                  </button>

                  <select
                    class="city-staff-select"
                    :value="city.user_id || ''"
                    :disabled="saving"
                    @change="handleAssignUser(city, $event)"
                  >
                    <option v-if="canShowAllStaff(city)" :value="showAllStaffValue">すべて</option>
                    <option value="">担当者未設定</option>
                    <option
                      v-for="person in staffOptions(city)"
                      :key="person.id"
                      :value="person.id"
                    >
                      {{ person.name }}
                    </option>
                  </select>

                  <button
                    v-if="city.parent_id"
                    type="button"
                    class="city-delete-button"
                    :disabled="saving"
                    @click="handleDeleteChild(city)"
                  >
                  <!-- アイコン：削除 -->
                  <Trash2 
                    :size="16" 
                    aria-hidden="true" 
                  />
                    削除
                  </button>
                </template>
              </div>

              <!-- 未所属市町村の地区入力欄 -->
              <div
                v-if="expandedCityId === city.id && hasChildren(city) && !city.parent_id"
                class="child-input-row"
              >
                <input
                  v-model="newCityName"
                  type="text"
                  placeholder="地区名を入力"
                  :disabled="saving"
                />
                <button
                  type="button"
                  :disabled="saving || !newCityName.trim()"
                  @click="handleCreateChild(city)"
                >
                <!-- アイコン：保存 -->
                <Save 
                  :size="16" 
                  aria-hidden="true" 
                />
                  保存
                </button>
              </div>

              <!-- 未所属市町村に属する地区一覧 -->
              <div
                v-for="child in availableCityChildren(city.id)"
                :key="child.id"
                class="city-row child-row"
              >
                <span class="child-toggle-spacer"></span>

                <button
                  type="button"
                  class="city-name"
                  @click="selectCity(child.id)"
                >
                  {{ child.name }}
                </button>

                <button
                  type="button"
                  class="city-action-button"
                  :disabled="saving"
                  @click="addCityToArea(child)"
                >
                <!-- アイコン：選択 -->
                <Check 
                  :size="16" 
                  aria-hidden="true" 
                />
                  選択
                </button>

                <select
                  class="city-staff-select"
                  :value="child.user_id || ''"
                  :disabled="saving"
                  @change="handleAssignUser(child, $event)"
                >
                  <option v-if="canShowAllStaff(child)" :value="showAllStaffValue">すべて</option>
                  <option value="">担当者未設定</option>
                  <option
                    v-for="person in staffOptions(child)"
                    :key="person.id"
                    :value="person.id"
                  >
                    {{ person.name }}
                  </option>
                </select>

                <button
                  type="button"
                  class="city-delete-button"
                  :disabled="saving"
                  @click="handleDeleteChild(child)"
                >
                <!-- アイコン：削除 -->
                <Trash2 
                  :size="16" 
                  aria-hidden="true" 
                />
                  削除
                </button>
              </div>
            </div>
          </div>
        </template>
      </section>
    </div>
  </section>
</template>