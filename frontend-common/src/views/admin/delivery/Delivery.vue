<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import {
  getDeliveryCategories,
  createDeliveryCategory,
  updateDeliveryCategory,
  reorderDeliveryCategories,
} from "../../../data/adminApi";

import "./Delivery.css";

interface FieldSetting {
  label: string;
  type: string;
  enabled: boolean;
  required: boolean;
  sort_no: number;
  options: string[];
  master?: string;
}

type FieldSettings = Record<string, FieldSetting>;

interface Delivery {
  id: string;
  category_name: string;
  sort_no: number;
  field_settings: FieldSettings;
  created_at?: unknown;
  updated_at?: unknown;
}

interface FieldRow extends FieldSetting {
  id: string;
}

const NEW_ID = "__new__";

const inputTypes = [
  { value: "text", label: "文字列" },
  { value: "textarea", label: "複数行文字列" },
  { value: "integer", label: "整数" },
  { value: "decimal", label: "小数" },
  { value: "money", label: "金額" },
  { value: "date", label: "日付" },
  { value: "boolean", label: "チェックボックス" },
  { value: "select", label: "選択リスト" },
  { value: "master", label: "マスター参照" },
];

const masterTypes = [
  { value: "software", label: "ソフトウェア" },
];

const defaultFields = [
  ["商品・機器名称", "text"],
  ["納品日", "date"],
  ["メーカー名", "text"],
  ["ソフトウェアマスター", "master"],
  ["品番", "text"],
  ["製造番号", "text"],
  ["保証・契約開始日", "date"],
  ["保証・契約期間", "decimal"],
  ["保証・契約終了日", "date"],
  ["契約区分", "select"],
  ["料金区分", "select"],
  ["金額", "money"],
  ["保守あり・なし", "boolean"],
  ["所有区分", "select"],
  ["備考", "textarea"],
] as const;

const list = ref<Delivery[]>([]);

const loading = ref(false);
const saving = ref(false);
const reordering = ref(false);

const errorMessage = ref("");

const selectedId = ref<string | null>(null);
const editingId = ref<string | null>(null);

const editForm = ref<Delivery | null>(null);
const editFields = ref<FieldRow[]>([]);

const draggedCategoryId = ref<string | null>(null);
const draggedFieldId = ref<string | null>(null);

const sortedList = computed(() =>
  [...list.value].sort(
    (a, b) => a.sort_no - b.sort_no
  )
);

const selectedCategory = computed(() =>
  list.value.find(
    (item) => item.id === selectedId.value
  ) ?? null
);

const currentCategory = computed(() =>
  editForm.value ?? selectedCategory.value
);

const isEditing = computed(() =>
  editingId.value !== null
);

const busy = computed(() =>
  loading.value ||
  saving.value ||
  reordering.value
);

const visibleFields = computed<FieldRow[]>(() => {
  if (isEditing.value) {
    return editFields.value;
  }

  if (!selectedCategory.value) {
    return [];
  }

  return toFieldRows(
    selectedCategory.value.field_settings
  );
});

const enabledCount = computed(() =>
  visibleFields.value.filter(
    (field) => field.enabled
  ).length
);

// 項目ID
function getFieldId(index: number): string {
  return `field_${String(index + 1).padStart(2, "0")}`;
}

// 初期項目設定
function createDefaultSettings(): FieldSettings {
  const settings: FieldSettings = {};

  for (let index = 0; index < 25; index++) {
    const field = defaultFields[index];

    settings[getFieldId(index)] = {
      label: field?.[0] ?? "",
      type: field?.[1] ?? "text",
      enabled: index < defaultFields.length,
      required: false,
      sort_no: index + 1,
      options: [],
    };
  }

  return settings;
}

// 項目設定を画面用の配列に変換
function toFieldRows(
  settings: FieldSettings
): FieldRow[] {
  return Object.entries(settings)
    .map(([id, field]) => ({
      ...field,
      id,
      options: [...field.options],
    }))
    .sort(
      (a, b) => a.sort_no - b.sort_no
    );
}

// APIデータの検証
function normalizeCategory(
  item: Delivery
): Delivery {
  const settings = item.field_settings;

  if (
    !settings ||
    typeof settings !== "object" ||
    Array.isArray(settings) ||
    Object.keys(settings).length !== 25
  ) {
    throw new Error(
      `「${item.category_name}」の項目設定が正しくありません。`
    );
  }

  const sortNumbers = new Set<number>();

  for (let index = 0; index < 25; index++) {
    const field = settings[getFieldId(index)];

    if (
      !field ||
      typeof field.label !== "string" ||
      !inputTypes.some(
        (type) => type.value === field.type
      ) ||
      typeof field.enabled !== "boolean" ||
      typeof field.required !== "boolean" ||
      !Number.isInteger(field.sort_no) ||
      field.sort_no < 1 ||
      field.sort_no > 25 ||
      sortNumbers.has(field.sort_no) ||
      !Array.isArray(field.options) ||
      !field.options.every(
        (option) => typeof option === "string"
      )
    ) {
      throw new Error(
        `「${item.category_name}」の項目設定が正しくありません。`
      );
    }

    sortNumbers.add(field.sort_no);
  }

  return {
    id: String(item.id),
    category_name: String(item.category_name ?? ""),
    sort_no: Number(item.sort_no ?? 0),
    field_settings: settings,
    created_at: item.created_at,
    updated_at: item.updated_at,
  };
}

// 一覧取得
const load = async (
  preferredId?: string
): Promise<boolean> => {
  loading.value = true;
  errorMessage.value = "";

  try {
    const data =
      await getDeliveryCategories<Delivery[]>();

    list.value = data.map(normalizeCategory);

    const targetId =
      preferredId ?? selectedId.value;

    if (
      targetId &&
      list.value.some(
        (item) => item.id === targetId
      )
    ) {
      selectedId.value = targetId;
    } else {
      selectedId.value =
        sortedList.value[0]?.id ?? null;
    }

    return true;
  } catch (error) {
    console.error(
      "納品分類の読み込みに失敗しました。",
      error
    );

    errorMessage.value =
      error instanceof Error
        ? error.message
        : "納品分類を読み込めませんでした。";

    return false;
  } finally {
    loading.value = false;
  }
};

// 分類選択
const selectCategory = (item: Delivery) => {
  if (busy.value || isEditing.value) {
    return;
  }

  selectedId.value = item.id;
  errorMessage.value = "";
};

// 編集開始
const openEdit = () => {
  const item = selectedCategory.value;

  if (
    !item ||
    busy.value ||
    isEditing.value
  ) {
    return;
  }

  editingId.value = item.id;

  editForm.value = {
    ...item,
    field_settings: item.field_settings,
  };

  editFields.value = toFieldRows(
    item.field_settings
  );

  errorMessage.value = "";
};

// 新規追加
const addNew = () => {
  if (busy.value || isEditing.value) {
    return;
  }

  const sortNo =
    sortedList.value.length > 0
      ? Math.max(
          ...sortedList.value.map(
            (item) => item.sort_no
          )
        ) + 1
      : 1;

  const settings = createDefaultSettings();

  editForm.value = {
    id: NEW_ID,
    category_name: "",
    sort_no: sortNo,
    field_settings: settings,
  };

  editFields.value = toFieldRows(settings);

  editingId.value = NEW_ID;
  errorMessage.value = "";
};

// 編集キャンセル
const cancelEdit = () => {
  if (saving.value) {
    return;
  }

  editingId.value = null;
  editForm.value = null;
  editFields.value = [];

  draggedFieldId.value = null;
  errorMessage.value = "";
};

// 使用状態変更
const setEnabled = (
  field: FieldRow,
  enabled: boolean
) => {
  if (!isEditing.value || saving.value) {
    return;
  }

  field.enabled = enabled;

  if (!enabled) {
    field.required = false;
  }
};

// 入力形式変更
const setFieldType = (
  field: FieldRow,
  type: string
) => {
  if (!isEditing.value || saving.value) {
    return;
  }

  field.type = type;
};

// 選択肢の表示
const getOptionsText = (
  field: FieldRow
): string => {
  return field.options.join("\n");
};

// 選択肢の変更
const setOptions = (
  field: FieldRow,
  value: string
) => {
  if (!isEditing.value || saving.value) {
    return;
  }

  field.options = value.split(/\r?\n/);
};

// 入力形式名
const getTypeLabel = (
  type: string
): string => {
  return inputTypes.find(
    (item) => item.value === type
  )?.label ?? type;
};

// マスター名
const getMasterLabel = (
  value?: string
): string => {
  return masterTypes.find(
    (item) => item.value === value
  )?.label ?? value ?? "未設定";
};

// 保存
const save = async () => {
  const form = editForm.value;

  if (
    !form ||
    !isEditing.value ||
    saving.value
  ) {
    return;
  }

  if (!form.category_name.trim()) {
    errorMessage.value =
      "分類名を入力してください。";
    return;
  }

  if (editFields.value.length !== 25) {
    errorMessage.value =
      "項目設定が正しくありません。";
    return;
  }

  const settings: FieldSettings = {};

  for (
    const [index, field]
    of editFields.value.entries()
  ) {
    const label = field.label.trim();

    if (field.enabled && !label) {
      errorMessage.value =
        `${index + 1}行目の項目名を入力してください。`;
      return;
    }

    const options = [
      ...new Set(
        field.options
          .map((option) => option.trim())
          .filter((option) => option !== "")
      ),
    ];

    const setting: FieldSetting = {
      label,
      type: field.type,
      enabled: field.enabled,
      required:
        field.enabled && field.required,
      sort_no: index + 1,
      options,
    };

    if (field.master !== undefined) {
      setting.master = field.master;
    }

    settings[field.id] = setting;
  }

  const data = {
    category_name: form.category_name.trim(),
    sort_no: form.sort_no,
    field_settings: settings,
  };

  saving.value = true;
  errorMessage.value = "";

  try {
    let savedId = form.id;

    if (form.id === NEW_ID) {
      const result =
        await createDeliveryCategory<{
          success: boolean;
          id: string;
        }>(data);

      savedId = String(result.id);
    } else {
      await updateDeliveryCategory(
        form.id,
        data
      );
    }

    editingId.value = null;
    editForm.value = null;
    editFields.value = [];

    selectedId.value = savedId;

    const loaded = await load(savedId);

    if (!loaded) {
      errorMessage.value =
        "保存しましたが、一覧を再取得できませんでした。";
    }
  } catch (error) {
    console.error(
      "納品分類の保存に失敗しました。",
      error
    );

    errorMessage.value =
      error instanceof Error
        ? error.message
        : "保存できませんでした。";
  } finally {
    saving.value = false;
  }
};

// 分類ドラッグ開始
const categoryDragStart = (
  event: DragEvent,
  item: Delivery
) => {
  if (busy.value || isEditing.value) {
    event.preventDefault();
    return;
  }

  draggedCategoryId.value = item.id;

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";

    event.dataTransfer.setData(
      "text/plain",
      item.id
    );
  }
};

// 分類並び替え
const categoryDrop = async (
  target: Delivery
) => {
  const sourceId = draggedCategoryId.value;

  draggedCategoryId.value = null;

  if (
    !sourceId ||
    sourceId === target.id ||
    busy.value ||
    isEditing.value
  ) {
    return;
  }

  const reordered = [...sortedList.value];

  const sourceIndex = reordered.findIndex(
    (item) => item.id === sourceId
  );

  const targetIndex = reordered.findIndex(
    (item) => item.id === target.id
  );

  if (sourceIndex < 0 || targetIndex < 0) {
    return;
  }

  const [moved] = reordered.splice(
    sourceIndex,
    1
  );

  if (!moved) {
    return;
  }

  reordered.splice(targetIndex, 0, moved);

  const previousList = list.value;

  list.value = reordered.map(
    (item, index) => ({
      ...item,
      sort_no: index + 1,
    })
  );

  reordering.value = true;
  errorMessage.value = "";

  try {
    await reorderDeliveryCategories(
      list.value.map((item) => item.id)
    );
  } catch (error) {
    console.error(
      "納品分類の並び替えに失敗しました。",
      error
    );

    list.value = previousList;

    await load();

    errorMessage.value =
      "分類の並び替えを保存できませんでした。";
  } finally {
    reordering.value = false;
  }
};

// 分類ドラッグ終了
const categoryDragEnd = () => {
  draggedCategoryId.value = null;
};

// 項目ドラッグ開始
const fieldDragStart = (
  event: DragEvent,
  field: FieldRow
) => {
  if (!isEditing.value || saving.value) {
    event.preventDefault();
    return;
  }

  draggedFieldId.value = field.id;

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";

    event.dataTransfer.setData(
      "text/plain",
      field.id
    );
  }
};

// 項目並び替え
const fieldDrop = (
  target: FieldRow
) => {
  const sourceId = draggedFieldId.value;

  draggedFieldId.value = null;

  if (
    !sourceId ||
    sourceId === target.id ||
    !isEditing.value ||
    saving.value
  ) {
    return;
  }

  const reordered = [...editFields.value];

  const sourceIndex = reordered.findIndex(
    (field) => field.id === sourceId
  );

  const targetIndex = reordered.findIndex(
    (field) => field.id === target.id
  );

  if (sourceIndex < 0 || targetIndex < 0) {
    return;
  }

  const [moved] = reordered.splice(
    sourceIndex,
    1
  );

  if (!moved) {
    return;
  }

  reordered.splice(targetIndex, 0, moved);

  editFields.value = reordered.map(
    (field, index) => ({
      ...field,
      sort_no: index + 1,
    })
  );
};

// 項目ドラッグ終了
const fieldDragEnd = () => {
  draggedFieldId.value = null;
};

onMounted(() => {
  void load();
});
</script>

<template>
  <section class="delivery-page">
    <div
      v-if="errorMessage"
      class="delivery-error"
      role="alert"
    >
      {{ errorMessage }}
    </div>

    <div
      v-if="loading"
      class="delivery-status"
    >
      読み込み中...
    </div>

    <div
      v-if="reordering"
      class="delivery-status"
    >
      分類の表示順を保存しています...
    </div>

    <div class="delivery-layout">

      <!-- 左側：納品分類一覧 -->
      <aside class="delivery-sidebar">
        <div class="delivery-sidebar-header">
          <span class="delivery-sidebar-title">
            納品分類
          </span>

          <button
            type="button"
            class="delivery-add"
            :disabled="busy || isEditing"
            @click="addNew"
          >
            ＋ 追加
          </button>
        </div>

        <div class="delivery-category-list">
          <div
            v-for="item in sortedList"
            :key="item.id"
            class="delivery-category-item"
            :class="{
              'delivery-category-selected':
                selectedId === item.id &&
                editingId !== NEW_ID,

              'delivery-category-dragging':
                draggedCategoryId === item.id,
            }"
            @dragover.prevent
            @drop.prevent="categoryDrop(item)"
          >
            <span
              class="delivery-category-handle"
              :draggable="!busy && !isEditing"
              title="分類の表示順を変更"
              @dragstart="
                categoryDragStart($event, item)
              "
              @dragend="categoryDragEnd"
            >
              ⠿
            </span>

            <button
              type="button"
              class="delivery-category-button"
              :disabled="busy || isEditing"
              @click="selectCategory(item)"
            >
              {{ item.category_name }}
            </button>
          </div>

          <div
            v-if="editingId === NEW_ID"
            class="
              delivery-category-item
              delivery-category-selected
              delivery-category-new
            "
          >
            {{ editForm?.category_name || "新規分類" }}
          </div>

          <div
            v-if="
              !loading &&
              sortedList.length === 0 &&
              editingId !== NEW_ID
            "
            class="delivery-empty"
          >
            分類がありません。
          </div>
        </div>
      </aside>

      <!-- 右側：項目設定 -->
      <main class="delivery-settings-panel">
        <template v-if="currentCategory">

          <!-- 分類名・操作ボタン -->
          <div class="delivery-settings-header">
            <div class="delivery-settings-name">
              <label class="delivery-settings-label">
                分類名
              </label>

              <input
                v-if="editForm"
                v-model="editForm.category_name"
                type="text"
                maxlength="50"
                placeholder="分類名を入力"
                class="delivery-category-input"
                :disabled="saving"
              />

              <span
                v-else
                class="delivery-current-name"
              >
                {{ currentCategory.category_name }}
              </span>
            </div>

            <div class="delivery-settings-actions">
              <template v-if="isEditing">
                <button
                  type="button"
                  class="delivery-cancel-button"
                  :disabled="saving"
                  @click="cancelEdit"
                >
                  キャンセル
                </button>

                <button
                  type="button"
                  class="delivery-save-button"
                  :disabled="
                    saving ||
                    !editForm?.category_name.trim()
                  "
                  @click="save"
                >
                  {{ saving ? "保存中..." : "保存" }}
                </button>
              </template>

              <button
                v-else
                type="button"
                class="delivery-edit-button"
                :disabled="busy"
                @click="openEdit"
              >
                編集
              </button>
            </div>
          </div>

          <!-- 項目設定の説明 -->
          <div class="delivery-settings-summary">
            <span>
              使用項目：{{ enabledCount }} / 25
            </span>

            <span
              v-if="isEditing"
              class="delivery-settings-hint"
            >
              左端のハンドルをドラッグして
              表示順を変更できます。
            </span>
          </div>

          <!-- 項目設定一覧 -->
          <div class="delivery-fields-wrap">
            <table class="delivery-fields-table">
              <thead>
                <tr>
                  <th class="delivery-field-order">
                    順序
                  </th>

                  <th class="delivery-field-enabled">
                    使用
                  </th>

                  <th class="delivery-field-label">
                    項目名
                  </th>

                  <th class="delivery-field-type">
                    入力形式
                  </th>

                  <th class="delivery-field-required">
                    必須
                  </th>

                  <th class="delivery-field-options">
                    選択肢・参照マスター
                  </th>
                </tr>
              </thead>

              <tbody>
                <tr
                  v-for="field in visibleFields"
                  :key="field.id"
                  :class="{
                    'delivery-field-disabled':
                      !field.enabled,

                    'delivery-field-dragging':
                      draggedFieldId === field.id,
                  }"
                  @dragover.prevent
                  @drop.prevent="fieldDrop(field)"
                >
                  <!-- 表示順 -->
                  <td class="delivery-field-order">
                    <div class="delivery-field-order-inner">
                      <span
                        v-if="isEditing"
                        class="delivery-field-handle"
                        :draggable="!saving"
                        title="項目の表示順を変更"
                        @dragstart="
                          fieldDragStart($event, field)
                        "
                        @dragend="fieldDragEnd"
                      >
                        ⠿
                      </span>

                      <span>
                        {{ field.sort_no }}
                      </span>
                    </div>
                  </td>

                  <!-- 使用状態 -->
                  <td class="delivery-field-enabled">
                    <input
                      type="checkbox"
                      :checked="field.enabled"
                      :disabled="!isEditing || saving"
                      :aria-label="
                        `${field.sort_no}行目を使用`
                      "
                      @change="
                        setEnabled(
                          field,
                          ($event.target as HTMLInputElement)
                            .checked
                        )
                      "
                    />
                  </td>

                  <!-- 項目名 -->
                  <td class="delivery-field-label">
                    <input
                      v-if="isEditing"
                      v-model="field.label"
                      type="text"
                      maxlength="100"
                      placeholder="項目名を入力"
                      class="delivery-field-input"
                      :disabled="saving"
                    />

                    <span v-else>
                      {{ field.label || "－" }}
                    </span>
                  </td>

                  <!-- 入力形式 -->
                  <td class="delivery-field-type">
                    <select
                      v-if="isEditing"
                      class="delivery-field-select"
                      :value="field.type"
                      :disabled="saving"
                      @change="
                        setFieldType(
                          field,
                          ($event.target as HTMLSelectElement)
                            .value
                        )
                      "
                    >
                      <option
                        v-for="type in inputTypes"
                        :key="type.value"
                        :value="type.value"
                      >
                        {{ type.label }}
                      </option>
                    </select>

                    <span v-else>
                      {{ getTypeLabel(field.type) }}
                    </span>
                  </td>

                  <!-- 必須入力 -->
                  <td class="delivery-field-required">
                    <input
                      v-model="field.required"
                      type="checkbox"
                      :disabled="
                        !isEditing ||
                        !field.enabled ||
                        saving
                      "
                      :aria-label="
                        `${field.sort_no}行目を必須にする`
                      "
                    />
                  </td>

                  <!-- 選択肢・マスター参照 -->
                  <td class="delivery-field-options">
                    <template v-if="field.type === 'select'">
                      <textarea
                        v-if="isEditing"
                        class="delivery-options-input"
                        rows="2"
                        placeholder="1行に1つずつ入力"
                        :value="getOptionsText(field)"
                        :disabled="saving"
                        @input="
                          setOptions(
                            field,
                            ($event.target as HTMLTextAreaElement)
                              .value
                          )
                        "
                      ></textarea>

                      <span v-else>
                        {{
                          field.options.join(" / ") ||
                          "未設定"
                        }}
                      </span>
                    </template>

                    <template
                      v-else-if="field.type === 'master'"
                    >
                      <select
                        v-if="isEditing"
                        v-model="field.master"
                        class="delivery-field-select"
                        :disabled="saving"
                      >
                        <option :value="undefined">
                          未設定
                        </option>

                        <option
                          v-for="master in masterTypes"
                          :key="master.value"
                          :value="master.value"
                        >
                          {{ master.label }}
                        </option>
                      </select>

                      <span v-else>
                        {{ getMasterLabel(field.master) }}
                      </span>
                    </template>

                    <span
                      v-else
                      class="delivery-field-no-options"
                    >
                      －
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <div
          v-else-if="!loading"
          class="delivery-settings-empty"
        >
          納品分類を選択してください。
        </div>
      </main>
    </div>
  </section>
</template>