
<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import {
  addDoc,
  collection,
  doc,
  getDocs,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "../../../firebase";
import "./Delivery.css";

interface Delivery {
  id: string;
  category_name: string;
  sort_no: number;
  show_item_name: boolean;
  show_delivery_date: boolean;
  show_maker: boolean;
  show_software_id: boolean;
  show_model_number: boolean;
  show_serial_number: boolean;
  show_start_date: boolean;
  show_years: boolean;
  show_end_date: boolean;
  show_contract_type: boolean;
  show_fee_type: boolean;
  show_amount: boolean;
  show_has_maintenance: boolean;
  show_ownership: boolean;
  show_memo: boolean;
  created_at?: unknown;
  updated_at?: unknown;
}

type FlagKey =
  | "show_item_name"
  | "show_delivery_date"
  | "show_maker"
  | "show_software_id"
  | "show_model_number"
  | "show_serial_number"
  | "show_start_date"
  | "show_years"
  | "show_end_date"
  | "show_contract_type"
  | "show_fee_type"
  | "show_amount"
  | "show_has_maintenance"
  | "show_ownership"
  | "show_memo";

const NEW_ID = "__new__";

const fields: { key: FlagKey; label: string }[] = [
  { key: "show_item_name", label: "商品・機器名称" },
  { key: "show_delivery_date", label: "納品日" },
  { key: "show_maker", label: "メーカー名" },
  { key: "show_software_id", label: "ソフトウェアマスター" },
  { key: "show_model_number", label: "品番" },
  { key: "show_serial_number", label: "製造番号" },
  { key: "show_start_date", label: "保証・契約開始日" },
  { key: "show_years", label: "保証・契約期間" },
  { key: "show_end_date", label: "保証・契約終了日" },
  { key: "show_contract_type", label: "契約区分" },
  { key: "show_fee_type", label: "料金区分" },
  { key: "show_amount", label: "金額" },
  { key: "show_has_maintenance", label: "保守あり・なし" },
  { key: "show_ownership", label: "所有区分" },
  { key: "show_memo", label: "備考" },
];

const list = ref<Delivery[]>([]);
const loading = ref(false);
const saving = ref(false);
const reordering = ref(false);
const errorMessage = ref("");

const editingId = ref<string | null>(null);
const editForm = ref<Delivery | null>(null);
const draggedId = ref<string | null>(null);

const sortedList = computed(() =>
  [...list.value].sort((a, b) => a.sort_no - b.sort_no)
);

const load = async () => {
  loading.value = true;
  errorMessage.value = "";

  try {
    const snapshot = await getDocs(
      collection(db, "delivery_categories")
    );

    list.value = snapshot.docs.map((item) => {
      const data = item.data();

      return {
        id: item.id,
        category_name: String(data.category_name ?? ""),
        sort_no: Number(data.sort_no ?? 0),
        show_item_name: data.show_item_name === true,
        show_delivery_date: data.show_delivery_date === true,
        show_maker: data.show_maker === true,
        show_software_id: data.show_software_id === true,
        show_model_number: data.show_model_number === true,
        show_serial_number: data.show_serial_number === true,
        show_start_date: data.show_start_date === true,
        show_years: data.show_years === true,
        show_end_date: data.show_end_date === true,
        show_contract_type: data.show_contract_type === true,
        show_fee_type: data.show_fee_type === true,
        show_amount: data.show_amount === true,
        show_has_maintenance: data.show_has_maintenance === true,
        show_ownership: data.show_ownership === true,
        show_memo: data.show_memo === true,
        created_at: data.created_at,
        updated_at: data.updated_at,
      };
    });
  } catch (error) {
    console.error("納品分類の読み込みに失敗しました。", error);
    errorMessage.value = "納品分類を読み込めませんでした。";
  } finally {
    loading.value = false;
  }
};

const openEdit = (item: Delivery) => {
  if (saving.value || reordering.value || editingId.value) return;

  editingId.value = item.id;
  editForm.value = { ...item };
};

const addNew = () => {
  if (saving.value || reordering.value || editingId.value) return;

  const sortNo =
    sortedList.value.length > 0
      ? Math.max(...sortedList.value.map((item) => item.sort_no)) + 1
      : 1;

  const item: Delivery = {
    id: NEW_ID,
    category_name: "",
    sort_no: sortNo,
    show_item_name: true,
    show_delivery_date: true,
    show_maker: true,
    show_software_id: true,
    show_model_number: true,
    show_serial_number: true,
    show_start_date: true,
    show_years: true,
    show_end_date: true,
    show_contract_type: true,
    show_fee_type: true,
    show_amount: true,
    show_has_maintenance: true,
    show_ownership: true,
    show_memo: true,
  };

  editingId.value = NEW_ID;
  editForm.value = item;
};

const cancelEdit = () => {
  if (saving.value) return;

  editingId.value = null;
  editForm.value = null;
  errorMessage.value = "";
};

const setName = (value: string) => {
  if (!editForm.value) return;
  editForm.value.category_name = value;
};

const setFlag = (key: FlagKey, checked: boolean) => {
  if (!editForm.value) return;
  editForm.value[key] = checked;
};

const currentValue = (item: Delivery, key: FlagKey) => {
  if (editingId.value === item.id && editForm.value) {
    return editForm.value[key];
  }

  return item[key];
};

const save = async () => {
  if (!editForm.value || !editingId.value || saving.value) return;

  const form = editForm.value;

  if (!form.category_name.trim()) {
    errorMessage.value = "分類名を入力してください。";
    return;
  }

  saving.value = true;
  errorMessage.value = "";

  const data = {
    category_name: form.category_name.trim(),
    sort_no: Number(form.sort_no),
    show_item_name: form.show_item_name,
    show_delivery_date: form.show_delivery_date,
    show_maker: form.show_maker,
    show_software_id: form.show_software_id,
    show_model_number: form.show_model_number,
    show_serial_number: form.show_serial_number,
    show_start_date: form.show_start_date,
    show_years: form.show_years,
    show_end_date: form.show_end_date,
    show_contract_type: form.show_contract_type,
    show_fee_type: form.show_fee_type,
    show_amount: form.show_amount,
    show_has_maintenance: form.show_has_maintenance,
    show_ownership: form.show_ownership,
    show_memo: form.show_memo,
  };

  try {
    if (form.id === NEW_ID) {
      await addDoc(collection(db, "delivery_categories"), {
        ...data,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      await updateDoc(
        doc(db, "delivery_categories", form.id),
        {
          ...data,
          updated_at: serverTimestamp(),
        }
      );
    }

    editingId.value = null;
    editForm.value = null;

    await load();
  } catch (error) {
    console.error("納品分類の保存に失敗しました。", error);
    errorMessage.value = "保存できませんでした。";
  } finally {
    saving.value = false;
  }
};

const dragStart = (
  event: DragEvent,
  item: Delivery
) => {
  if (editingId.value || reordering.value) {
    event.preventDefault();
    return;
  }

  draggedId.value = item.id;

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", item.id);
  }
};

const dragOver = (event: DragEvent) => {
  event.preventDefault();

  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = "move";
  }
};

const dropRow = async (
  event: DragEvent,
  target: Delivery
) => {
  event.preventDefault();

  const sourceId = draggedId.value;
  draggedId.value = null;

  if (
    !sourceId ||
    sourceId === target.id ||
    editingId.value ||
    reordering.value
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

  if (sourceIndex < 0 || targetIndex < 0) return;

  const [moved] = reordered.splice(sourceIndex, 1);
  reordered.splice(targetIndex, 0, moved);

  list.value = reordered.map((item, index) => ({
    ...item,
    sort_no: index + 1,
  }));

  reordering.value = true;
  errorMessage.value = "";

  try {
    const batch = writeBatch(db);

    for (const item of list.value) {
      batch.update(
        doc(db, "delivery_categories", item.id),
        {
          sort_no: item.sort_no,
          updated_at: serverTimestamp(),
        }
      );
    }

    await batch.commit();
  } catch (error) {
    console.error("納品分類の並び替えに失敗しました。", error);
    errorMessage.value = "並び替えを保存できませんでした。";
    await load();
  } finally {
    reordering.value = false;
  }
};

const dragEnd = () => {
  draggedId.value = null;
};

onMounted(load);
</script>

<template>
  <section class="delivery-page">
    <div class="delivery-header">
      <h2>納品分類</h2>

      <div class="delivery-header-actions">
        <button
          type="button"
          class="delivery-reload"
          :disabled="loading || saving || reordering"
          @click="load"
        >
          再読み込み
        </button>

        <button
          type="button"
          class="delivery-add"
          :disabled="loading || saving || reordering || !!editingId"
          @click="addNew"
        >
          ＋ 新規追加
        </button>
      </div>
    </div>

    <p v-if="errorMessage" class="delivery-error">
      {{ errorMessage }}
    </p>

    <p v-if="reordering" class="delivery-status">
      並び替えを保存しています...
    </p>

    <div class="delivery-table-wrap">
      <table class="delivery-table">
        <thead>
          <tr>
            <th class="delivery-category-heading">分類名</th>

            <th
              v-for="field in fields"
              :key="field.key"
              class="delivery-flag-heading"
              :title="field.label"
            >
              {{ field.label }}
            </th>

            <th class="delivery-action-heading">操作</th>
          </tr>
        </thead>

        <tbody>
          <tr v-if="loading">
            <td
              :colspan="fields.length + 2"
              class="delivery-message"
            >
              読み込み中...
            </td>
          </tr>

          <tr
            v-else
            v-for="item in sortedList"
            :key="item.id"
            :class="{
              'delivery-row-editing': editingId === item.id,
              'delivery-row-dragging': draggedId === item.id
            }"
            :draggable="!editingId && !reordering"
            @dblclick="openEdit(item)"
            @dragstart="dragStart($event, item)"
            @dragover="dragOver"
            @drop="dropRow($event, item)"
            @dragend="dragEnd"
          >
            <td class="delivery-category-cell">
              <input
                v-if="editingId === item.id"
                type="text"
                maxlength="50"
                :value="editForm?.category_name"
                class="delivery-name-input"
                @input="
                  setName(($event.target as HTMLInputElement).value)
                "
              />

              <span v-else>
                {{ item.category_name }}
              </span>
            </td>

            <td
              v-for="field in fields"
              :key="field.key"
              class="delivery-flag-cell"
              :title="field.label"
            >
              <input
                type="checkbox"
                :checked="currentValue(item, field.key)"
                :disabled="editingId !== item.id || saving"
                @change="
                  setFlag(
                    field.key,
                    ($event.target as HTMLInputElement).checked
                  )
                "
              />
            </td>

            <td class="delivery-action-cell">
              <template v-if="editingId === item.id">
                <button
                  type="button"
                  class="delivery-cancel-icon"
                  aria-label="キャンセル"
                  title="変更を破棄"
                  :disabled="saving"
                  @click="cancelEdit"
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M18 6 6 18" />
                    <path d="m6 6 12 12" />
                  </svg>
                </button>

                <button
                  type="button"
                  class="delivery-save-icon"
                  aria-label="保存"
                  title="保存"
                  :disabled="saving || !editForm?.category_name.trim()"
                  @click="save"
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M5 3h12l4 4v14H3V3Z" />
                    <path d="M7 3v6h10V3" />
                    <path d="M7 21v-8h10v8" />
                  </svg>
                </button>
              </template>

              <button
                v-if="editingId !== item.id"
                type="button"
                class="delivery-edit"
                aria-label="編集"
                title="編集"
                :disabled="!!editingId || saving || reordering"
                @click="openEdit(item)"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M12 20h9" />
                  <path
                    d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"
                  />
                </svg>
              </button>
            </td>
          </tr>

          <tr
            v-if="!loading && sortedList.length === 0 && !editingId"
          >
            <td
              :colspan="fields.length + 2"
              class="delivery-message"
            >
              分類データがありません。
            </td>
          </tr>

          <tr
            v-if="editingId === NEW_ID && editForm"
            class="delivery-row-editing delivery-row-new"
          >
            <td class="delivery-category-cell">
              <input
                type="text"
                maxlength="50"
                placeholder="分類名を入力"
                class="delivery-name-input"
                :value="editForm.category_name"
                @input="
                  setName(($event.target as HTMLInputElement).value)
                "
              />
            </td>

            <td
              v-for="field in fields"
              :key="field.key"
              class="delivery-flag-cell"
              :title="field.label"
            >
              <input
                type="checkbox"
                :checked="editForm[field.key]"
                :disabled="saving"
                @change="
                  setFlag(
                    field.key,
                    ($event.target as HTMLInputElement).checked
                  )
                "
              />
            </td>

            <td class="delivery-action-cell">
              <button
                type="button"
                class="delivery-cancel-icon"
                aria-label="キャンセル"
                title="新規登録を取り消す"
                :disabled="saving"
                @click="cancelEdit"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>

              <button
                type="button"
                class="delivery-save-icon"
                aria-label="保存"
                title="保存"
                :disabled="saving || !editForm.category_name.trim()"
                @click="save"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M5 3h12l4 4v14H3V3Z" />
                  <path d="M7 3v6h10V3" />
                  <path d="M7 21v-8h10v8" />
                </svg>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
