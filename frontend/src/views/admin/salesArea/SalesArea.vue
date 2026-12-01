<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "../../../firebase";
import { prefectures } from "../../../data/prefectures";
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
  sort_order?: number;
};

type Staff = {
  id: string;
  code?: string;
  name: string;
  role: string;
  enabled: boolean;
  deleted?: boolean;
};

type PrefectureSettingsData = {
  prefecture_settings?: {
    visible_codes?: string[];
    sort_order?: string[];
  };
};

// ========================================
// 基本データ・状態
// ========================================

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

// ========================================
// 都道府県共通設定
// ========================================

const visibleCodes = ref<string[]>(
  prefectures.map((p) => p.code)
);

const prefectureOrder = ref<string[]>(
  prefectures.map((p) => p.code)
);

const loadingSettings = ref(false);
const savingSettings = ref(false);
const settingsError = ref("");

const settingsRef = doc(db, "system_settings", "common");

// 都道府県の表示順を適用
function orderedPrefectures(): Prefecture[] {
  const byCode = new Map(
    prefectures.map((p) => [p.code, p])
  );

  const result = prefectureOrder.value
    .map((code) => byCode.get(code))
    .filter((p): p is Prefecture => Boolean(p));

  for (const prefecture of prefectures) {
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

// 都道府県設定の読み込み
async function loadSettings() {
  loadingSettings.value = true;
  settingsError.value = "";

  try {
    const snapshot = await getDoc(settingsRef);

    if (!snapshot.exists()) {
      visibleCodes.value = prefectures.map((p) => p.code);
      prefectureOrder.value = prefectures.map((p) => p.code);
      return;
    }

    const data = snapshot.data() as PrefectureSettingsData;
    const settings = data.prefecture_settings;
    const validCodes = new Set(
      prefectures.map((p) => p.code)
    );

    visibleCodes.value = Array.isArray(settings?.visible_codes)
      ? settings.visible_codes.filter((code) =>
          validCodes.has(code)
        )
      : prefectures.map((p) => p.code);

    const savedOrder = Array.isArray(settings?.sort_order)
      ? settings.sort_order
      : [];

    prefectureOrder.value = [
      ...savedOrder.filter((code) => validCodes.has(code)),
      ...prefectures
        .map((p) => p.code)
        .filter((code) => !savedOrder.includes(code)),
    ];
  } catch (error) {
    console.error(
      "都道府県設定の読み込みに失敗しました:",
      error
    );

    settingsError.value = "都道府県設定を読み込めませんでした。";
    visibleCodes.value = prefectures.map((p) => p.code);
    prefectureOrder.value = prefectures.map((p) => p.code);
  } finally {
    loadingSettings.value = false;
  }
}

// 都道府県設定の保存
async function savePrefSettings(settings: {
  visibleCodes: string[];
  prefectureOrder: string[];
}) {
  savingSettings.value = true;
  settingsError.value = "";

  try {
    const validCodes = new Set(
      prefectures.map((p) => p.code)
    );

    const nextVisibleCodes = settings.visibleCodes.filter(
      (code) => validCodes.has(code)
    );

    const nextOrder = settings.prefectureOrder.filter(
      (code) => validCodes.has(code)
    );

    for (const prefecture of prefectures) {
      if (!nextOrder.includes(prefecture.code)) {
        nextOrder.push(prefecture.code);
      }
    }

    await setDoc(
      settingsRef,
      {
        prefecture_settings: {
          visible_codes: nextVisibleCodes,
          sort_order: nextOrder,
        },
        updated_at: serverTimestamp(),
      },
      { merge: true }
    );

    visibleCodes.value = nextVisibleCodes;
    prefectureOrder.value = nextOrder;
  } catch (error) {
    console.error(
      "都道府県設定の保存に失敗しました:",
      error
    );

    settingsError.value = "都道府県設定を保存できませんでした。";
    throw error;
  } finally {
    savingSettings.value = false;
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

// 営業エリア名の取得
function getAreaName(areaId: string) {
  return (
    salesAreas.value.find((area) => area.id === areaId)?.name ??
    "不明な営業エリア"
  );
}

// ========================================
// Firestoreデータ取得
// ========================================

async function loadData() {
  loading.value = true;
  errorMessage.value = "";

  try {
    const [areaSnap, citySnap, staffSnap] = await Promise.all([
      getDocs(collection(db, "sales_areas")),
      getDocs(collection(db, "cities")),
      getDocs(collection(db, "users")),
    ]);

    salesAreas.value = areaSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    } as SalesArea));

    cities.value = citySnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    } as City));

    staff.value = staffSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    } as Staff));

    if (
      !visiblePrefectures.value.some(
        (p) => p.code === selectedPrefectureCode.value
      )
    ) {
      selectedPrefectureCode.value =
        visiblePrefectures.value[0]?.code ?? "";
    }

    if (
      selectedAreaId.value &&
      !salesAreas.value.some(
        (area) => area.id === selectedAreaId.value
      )
    ) {
      selectedAreaId.value = "";
      selectedCityId.value = "";
    }
  } catch (error) {
    console.error("営業エリア管理データ取得エラー:", error);

    errorMessage.value =
      "データを読み込めませんでした。Firestoreの設定を確認してください。";
  } finally {
    loading.value = false;
  }
}

// ========================================
// 都道府県・営業エリア・市町村の選択
// ========================================

function changePrefecture() {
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
    const nextOrder =
      filteredAreas.value.reduce(
        (max, area) => Math.max(max, area.sort_order ?? 0),
        0
      ) + 1;

    const result = await addDoc(
      collection(db, "sales_areas"),
      {
        prefecture_code: selectedPrefectureCode.value,
        name,
        enabled: true,
        sort_order: nextOrder,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      }
    );

    salesAreas.value.push({
      id: result.id,
      prefecture_code: selectedPrefectureCode.value,
      name,
      enabled: true,
      sort_order: nextOrder,
    });

    selectedAreaId.value = result.id;
    selectedCityId.value = "";
    editingAreaId.value = result.id;
    editingAreaName.value = name;
    newAreaName.value = "";
  } catch (error) {
    console.error(error);
    errorMessage.value = "営業エリアを登録できませんでした。";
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
    await updateDoc(doc(db, "sales_areas", area.id), {
      name,
      updated_at: serverTimestamp(),
    });

    area.name = name;
    errorMessage.value = "";
  } catch (error) {
    console.error(error);
    errorMessage.value = "営業エリア名を変更できませんでした。";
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
  areas.splice(toIndex, 0, movedArea);

  saving.value = true;
  errorMessage.value = "";

  try {
    const batch = writeBatch(db);

    areas.forEach((item, index) => {
      batch.update(doc(db, "sales_areas", item.id), {
        sort_order: index + 1,
        updated_at: serverTimestamp(),
      });
    });

    await batch.commit();

    areas.forEach((item, index) => {
      item.sort_order = index + 1;
    });
  } catch (error) {
    console.error(error);
    errorMessage.value = "営業エリアの並び替えに失敗しました。";
  } finally {
    saving.value = false;
  }
}

// 営業エリアの有効・無効切り替え
async function toggleArea(area: SalesArea) {
  errorMessage.value = "";

  try {
    const newEnabled = !area.enabled;

    await updateDoc(doc(db, "sales_areas", area.id), {
      enabled: newEnabled,
      updated_at: serverTimestamp(),
    });

    area.enabled = newEnabled;
  } catch (error) {
    console.error(error);
    errorMessage.value = "営業エリアを更新できませんでした。";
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

// 同じ親に属する区・市町村・地区を取得
function getSiblingCities(city: City) {
  return cities.value
    .filter(
      (item) =>
        item.prefecture_code === city.prefecture_code &&
        item.sales_area_id === city.sales_area_id &&
        (item.parent_id ?? null) === (city.parent_id ?? null)
    )
    .sort((a, b) => {
      const orderA = a.sort_order ?? 999999;
      const orderB = b.sort_order ?? 999999;

      return (
        orderA - orderB ||
        a.name.localeCompare(b.name, "ja")
      );
    });
}

// 並び順の次の番号
function getNextSortOrder(items: City[]) {
  return (
    items.reduce(
      (max, item) => Math.max(max, item.sort_order ?? 0),
      0
    ) + 1
  );
}

// ドラッグによる市町村・地区の並び替え
async function reorderCity(
  draggedCity: City,
  targetCity: City
) {
  if (draggedCity.id === targetCity.id) return;

  const siblings = getSiblingCities(draggedCity);

  if (!siblings.some((item) => item.id === targetCity.id)) {
    return;
  }

  const fromIndex = siblings.findIndex(
    (item) => item.id === draggedCity.id
  );

  const toIndex = siblings.findIndex(
    (item) => item.id === targetCity.id
  );

  if (fromIndex < 0 || toIndex < 0) return;

  const reordered = [...siblings];
  const [moved] = reordered.splice(fromIndex, 1);
  reordered.splice(toIndex, 0, moved);

  errorMessage.value = "";

  try {
    const batch = writeBatch(db);

    reordered.forEach((city, index) => {
      const sortOrder = index + 1;

      batch.update(doc(db, "cities", city.id), {
        sort_order: sortOrder,
        updated_at: serverTimestamp(),
      });
    });

    await batch.commit();

    reordered.forEach((city, index) => {
      city.sort_order = index + 1;
    });
  } catch (error) {
    console.error(error);
    errorMessage.value = "並び順を保存できませんでした。";
  }
}

// 市町村を別の営業エリアへ移動
async function addCityToArea(city: City) {
  if (!selectedAreaId.value) return;

  if (hasChildren(city)) {
    errorMessage.value =
      "地区を持つ市町村は営業エリアに割り当てできません。";
    return;
  }

  if (city.sales_area_id === selectedAreaId.value) return;

  if (city.sales_area_id) {
    const oldAreaName = getAreaName(city.sales_area_id);

    const confirmed = window.confirm(
      `「${city.name}」は現在「${oldAreaName}」に所属しています。\n「${selectedArea.value?.name}」へ移動しますか？`
    );

    if (!confirmed) return;
  }

  errorMessage.value = "";

  try {
    const targetSiblings = cities.value.filter(
      (item) =>
        item.prefecture_code === city.prefecture_code &&
        item.sales_area_id === selectedAreaId.value &&
        (item.parent_id ?? null) === (city.parent_id ?? null) &&
        item.id !== city.id
    );

    const sortOrder = getNextSortOrder(targetSiblings);

    await updateDoc(doc(db, "cities", city.id), {
      sales_area_id: selectedAreaId.value,
      sort_order: sortOrder,
      updated_at: serverTimestamp(),
    });

    city.sales_area_id = selectedAreaId.value;
    city.sort_order = sortOrder;
    selectedCityId.value = city.id;
  } catch (error) {
    console.error(error);
    errorMessage.value = "市町村を移動できませんでした。";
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
    await updateDoc(doc(db, "cities", city.id), {
      sales_area_id: "",
      updated_at: serverTimestamp(),
    });

    city.sales_area_id = "";
    selectedCityId.value = "";
  } catch (error) {
    console.error(error);
    errorMessage.value =
      "営業エリアから解除できませんでした。";
  }
}

// 市町村・地区の有効・無効切り替え
async function toggleCity(city: City) {
  const isParent = hasChildren(city);

  if (isParent && !city.enabled) {
    errorMessage.value =
      "地区を持つ市町村は有効にできません。";
    return;
  }

  errorMessage.value = "";

  try {
    const newEnabled = !city.enabled;

    const updateData: {
      enabled: boolean;
      updated_at: ReturnType<typeof serverTimestamp>;
      sales_area_id?: string;
    } = {
      enabled: newEnabled,
      updated_at: serverTimestamp(),
    };

    if (isParent) {
      updateData.sales_area_id = "";
    }

    await updateDoc(doc(db, "cities", city.id), updateData);

    city.enabled = newEnabled;

    if (isParent) {
      city.sales_area_id = "";
    }
  } catch (error) {
    console.error(error);
    errorMessage.value = "市町村の状態を更新できませんでした。";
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
    const siblings = cities.value.filter(
      (city) =>
        city.prefecture_code === parent.prefecture_code &&
        city.parent_id === parent.id
    );

    const sortOrder = getNextSortOrder(siblings);
    const newCityRef = doc(collection(db, "cities"));

    const batch = writeBatch(db);

    batch.update(doc(db, "cities", parent.id), {
      sales_area_id: "",
      enabled: false,
      updated_at: serverTimestamp(),
    });

    batch.set(newCityRef, {
      parent_id: parent.id,
      prefecture_code: parent.prefecture_code,
      base_city_code: parent.base_city_code,
      name,
      sales_area_id: "",
      user_id: "",
      enabled: true,
      sort_order: sortOrder,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    await batch.commit();

    parent.sales_area_id = "";
    parent.enabled = false;

    cities.value.push({
      id: newCityRef.id,
      parent_id: parent.id,
      prefecture_code: parent.prefecture_code,
      base_city_code: parent.base_city_code,
      name,
      sales_area_id: "",
      user_id: "",
      enabled: true,
      sort_order: sortOrder,
    });

    newCityName.value = "";
  } catch (error) {
    console.error(error);
    errorMessage.value = "地区を登録できませんでした。";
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
    const companiesQuery = query(
      collection(db, "companies"),
      where("city_id", "==", city.id)
    );

    const companiesSnapshot = await getDocs(companiesQuery);
    const usageCount = companiesSnapshot.size;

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

    await deleteDoc(doc(db, "cities", city.id));

    cities.value = cities.value.filter(
      (item) => item.id !== city.id
    );

    if (selectedCityId.value === city.id) {
      selectedCityId.value = "";
    }
  } catch (error) {
    console.error(error);
    errorMessage.value =
      "地区の使用件数確認または削除に失敗しました。";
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
    await updateDoc(doc(db, "cities", city.id), {
      user_id: userId,
      updated_at: serverTimestamp(),
    });

    city.user_id = userId;
  } catch (error) {
    console.error(error);
    errorMessage.value = "担当者を更新できませんでした。";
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

// 地区入力欄の展開状態
const expandedCityId = ref("");

// ドラッグ中の市町村・地区
const draggingCity = ref<City | null>(null);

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

// 市町村・地区のドラッグ開始
function startCityDrag(city: City) {
  draggingCity.value = city;
}

// 市町村・地区のドロップ
async function dropCity(targetCity: City) {
  const sourceCity = draggingCity.value;
  draggingCity.value = null;

  if (!sourceCity || sourceCity.id === targetCity.id) return;

  await reorderCity(sourceCity, targetCity);
}

// 市町村・地区のドラッグ終了
function endCityDrag() {
  draggingCity.value = null;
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
function handleAssignUser(city: City, event: Event) {
  const target = event.target as HTMLSelectElement;
  void assignUser(city, target.value);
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

    if (!settings.visibleCodes.includes(selectedPrefectureCode.value)) {
      const nextCode =
        settings.prefectureOrder.find((code) =>
          settings.visibleCodes.includes(code)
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
  await loadSettings();
  await loadData();
});
</script>
<template>
  <section class="sales-area-page">
    <header class="sales-area-header">
      <div class="sales-area-title">
        <span class="sales-area-title-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path
              d="M3 6.5 8.5 4l7 2.5L21 4v13.5L15.5 20l-7-2.5L3 20V6.5Z"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linejoin="round"
            />
            <path
              d="M8.5 4v13.5M15.5 6.5V20"
              stroke="currentColor"
              stroke-width="1.7"
            />
          </svg>
        </span>

        <div>
          <h1>営業エリア管理</h1>
          <p>都道府県・営業エリア・区市町村・地区・担当者を管理します。</p>
        </div>
      </div>

      <button
        class="refresh-button"
        type="button"
        :disabled="loading"
        @click="loadData"
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M20 7v5h-5M4 17v-5h5"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <path
            d="M5.6 9a7 7 0 0 1 11.7-2L20 12M4 12l2.7 5a7 7 0 0 0 11.7-2"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        再読み込み
      </button>
    </header>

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
    <div
      class="sales-area-columns"
      :style="{
        gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)'
      }"
    >
      <!-- 営業エリア一覧 -->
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
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M4 20V8l8-4 8 4v12H4Z"
                  stroke="currentColor"
                  stroke-width="1.7"
                  stroke-linejoin="round"
                />
                <path
                  d="M9 20v-6h6v6M8 9h.01M12 9h.01M16 9h.01"
                  stroke="currentColor"
                  stroke-width="1.7"
                  stroke-linecap="round"
                />
              </svg>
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
                  chosen: selectedCityId === city.id,
                  dragging: draggingCity?.id === city.id
                }"
                @dragover.prevent
                @drop.prevent="dropCity(city)"
              >
                <span
                  class="city-drag-handle"
                  draggable="true"
                  title="ドラッグして並び替え"
                  @dragstart.stop="startCityDrag(city)"
                  @dragend="endCityDrag"
                >
                  ⠿
                </span>

                <button
                  v-if="!city.parent_id"
                  type="button"
                  class="child-toggle-button"
                  :class="{ 'has-children': hasChildren(city) }"
                  :title="expandedCityId === city.id ? '地区を閉じる' : '地区を表示・追加'"
                  @click="toggleChildInput(city)"
                >
                  {{ expandedCityId === city.id ? "－" : "＋" }}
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
                  解除
                </button>

                <select
                  class="city-staff-select"
                  :value="city.user_id || ''"
                  :disabled="hasChildren(city) || saving"
                  @change="handleAssignUser(city, $event)"
                >
                  <option value="">担当者未設定</option>
                  <option
                    v-for="person in availableStaff"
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
                  保存
                </button>
              </div>

              <!-- 所属する地区一覧 -->
              <div
                v-for="child in cityChildren(city.id)"
                :key="child.id"
                class="city-row child-row"
                :class="{
                  chosen: selectedCityId === child.id,
                  dragging: draggingCity?.id === child.id
                }"
                @dragover.prevent
                @drop.prevent="dropCity(child)"
              >
                <span
                  class="city-drag-handle"
                  draggable="true"
                  title="ドラッグして並び替え"
                  @dragstart.stop="startCityDrag(child)"
                  @dragend="endCityDrag"
                >
                  ⠿
                </span>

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
                  解除
                </button>

                <select
                  class="city-staff-select"
                  :value="child.user_id || ''"
                  :disabled="saving"
                  @change="handleAssignUser(child, $event)"
                >
                  <option value="">担当者未設定</option>
                  <option
                    v-for="person in availableStaff"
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
                  {{ expandedCityId === city.id ? "－" : "＋" }}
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
                    選択
                  </button>

                  <select
                    class="city-staff-select"
                    :value="city.user_id || ''"
                    :disabled="saving"
                    @change="handleAssignUser(city, $event)"
                  >
                    <option value="">担当者未設定</option>
                    <option
                      v-for="person in availableStaff"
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
                  選択
                </button>

                <select
                  class="city-staff-select"
                  :value="child.user_id || ''"
                  :disabled="saving"
                  @change="handleAssignUser(child, $event)"
                >
                  <option value="">担当者未設定</option>
                  <option
                    v-for="person in availableStaff"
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