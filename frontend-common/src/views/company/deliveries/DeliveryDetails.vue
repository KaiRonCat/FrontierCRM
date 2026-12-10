<script setup lang="ts">
import { ref } from "vue";

import "./DeliveryDetails.css";

type FieldValue = string | boolean | null;

interface FieldSetting {
  type: string;
  label: string;
  enabled: boolean;
  required: boolean;
  sort_no: number;
  options: string[];
}

interface Category {
  id: string;
  category_name: string;
  field_settings?: Record<string, FieldSetting>;
}

interface Software {
  id: string | number;
  name_short?: string;
  name?: string;
}

interface Delivery {
  id: string;
  category_id?: string | null;
  field_values?: Record<string, FieldValue>;
  delivery_date?: unknown;
  start_date?: unknown;
  end_date?: unknown;
  years?: unknown;
  amount?: unknown;
  has_maintenance?: boolean | null;
}

interface InputRow {
  id: string;
  category_id: string;
  values: Record<string, FieldValue>;
}

const props = defineProps<{
  deliveries: Delivery[];
  categories: Category[];
  softwareMaster: Software[];
  disabled?: boolean;
}>();

const emit = defineEmits<{
  (
    event: "update-field",
    id: string,
    field: string,
    value: FieldValue
  ): void;
}>();

function createRow(): InputRow {
  return {
    id: `new-${crypto.randomUUID()}`,
    category_id: "",
    values: {},
  };
}

const rows = ref<InputRow[]>([
  createRow(),
  createRow(),
  createRow(),
]);

function addRow(): void {
  if (props.disabled) return;

  rows.value.push(createRow());
}

function clearRow(row: InputRow): void {
  emit(
    "update-field",
    row.id,
    "__cancel__",
    null
  );

  row.category_id = "";
  row.values = {};
}

function removeRow(index: number): void {
  if (props.disabled) return;

  const row = rows.value[index];

  if (!row) return;

  clearRow(row);

  if (rows.value.length > 3) {
    rows.value.splice(index, 1);
  }
}

function changeCategory(
  row: InputRow,
  event: Event
): void {
  if (props.disabled) return;

  const value = (
    event.target as HTMLSelectElement
  ).value;

  if (row.category_id === value) return;

  clearRow(row);

  if (!value) return;

  row.category_id = value;

  emit(
    "update-field",
    row.id,
    "category_id",
    value
  );
}

function getFields(
  row: InputRow
): [string, FieldSetting][] {
  const category = props.categories.find(
    (item) =>
      String(item.id) === row.category_id
  );

  if (!category) return [];

  return Object.entries(
    category.field_settings ?? {}
  )
    .filter(([key]) =>
      /^field_(0[1-9]|1[0-9]|2[0-5])$/.test(key)
    )
    .sort(
      ([keyA, a], [keyB, b]) =>
        a.sort_no - b.sort_no ||
        keyA.localeCompare(keyB)
    );
}

function getValue(
  row: InputRow,
  key: string
): string {
  const value = row.values[key];

  if (
    value === null ||
    value === undefined
  ) {
    return "";
  }

  return String(value);
}

function changeField(
  row: InputRow,
  key: string,
  type: string,
  event: Event
): void {
  if (
    props.disabled ||
    !row.category_id
  ) {
    return;
  }

  const target = event.target as
    | HTMLInputElement
    | HTMLSelectElement
    | HTMLTextAreaElement;

  let value: FieldValue =
    target.value || null;

  if (type === "boolean") {
    value =
      target.value === ""
        ? null
        : target.value === "true";
  }

  row.values[key] = value;

  emit(
    "update-field",
    row.id,
    key,
    value
  );
}

function inputType(type: string): string {
  switch (type) {
    case "date":
      return "date";

    case "decimal":
    case "money":
    case "number":
    case "integer":
      return "number";

    default:
      return "text";
  }
}
</script>

<template>
  <section class="delivery-details">

    <div class="delivery-details-header">

      <span class="delivery-details-title">
        納品明細
      </span>

      <button
        type="button"
        class="delivery-details-add"
        :disabled="disabled"
        title="納品明細を1行追加"
        @click="addRow"
      >
        ＋
      </button>

    </div>

    <div class="delivery-details-list">

      <div
        v-for="(row, index) in rows"
        :key="row.id"
        class="delivery-details-row"
      >

        <!-- 納品分類 -->
        <div class="delivery-details-category">

          <label class="delivery-details-label">
            納品分類
          </label>

          <div class="delivery-details-category-controls">

            <select
              class="delivery-details-input"
              :value="row.category_id"
              :disabled="disabled"
              @change="changeCategory(row, $event)"
            >

              <option value="">
                未選択
              </option>

              <option
                v-for="category in categories"
                :key="category.id"
                :value="String(category.id)"
              >
                {{ category.category_name }}
              </option>

            </select>

            <button
              type="button"
              class="delivery-details-remove"
              :disabled="
                disabled ||
                (
                  !row.category_id &&
                  rows.length <= 3
                )
              "
              title="入力を取り消す"
              @click="removeRow(index)"
            >
              ×
            </button>

          </div>

        </div>

        <!-- 入力項目 -->
        <div class="delivery-details-scroll">

          <div
            v-for="[key, field] in getFields(row)"
            :key="key"
            class="delivery-details-field"
          >

            <label class="delivery-details-label">
              {{ field.label || key }}
            </label>

            <!-- 無効項目 -->
            <input
              v-if="!field.enabled"
              class="delivery-details-input"
              type="text"
              disabled
            />

            <!-- ソフトウェア -->
            <select
              v-else-if="field.type === 'master'"
              class="delivery-details-input"
              :value="getValue(row, key)"
              :disabled="disabled"
              @change="
                changeField(
                  row,
                  key,
                  field.type,
                  $event
                )
              "
            >

              <option value="">
                未選択
              </option>

              <option
                v-for="software in softwareMaster"
                :key="software.id"
                :value="String(software.id)"
              >
                {{
                  software.name_short ||
                  software.name ||
                  software.id
                }}
              </option>

            </select>

            <!-- あり・なし -->
            <select
              v-else-if="field.type === 'boolean'"
              class="delivery-details-input"
              :value="getValue(row, key)"
              :disabled="disabled"
              @change="
                changeField(
                  row,
                  key,
                  field.type,
                  $event
                )
              "
            >

              <option value="">
                未選択
              </option>

              <option value="true">
                あり
              </option>

              <option value="false">
                なし
              </option>

            </select>

            <!-- 選択項目 -->
            <select
              v-else-if="field.type === 'select'"
              class="delivery-details-input"
              :value="getValue(row, key)"
              :disabled="disabled"
              @change="
                changeField(
                  row,
                  key,
                  field.type,
                  $event
                )
              "
            >

              <option value="">
                未選択
              </option>

              <option
                v-for="option in field.options"
                :key="option"
                :value="option"
              >
                {{ option }}
              </option>

            </select>

            <!-- 備考 -->
            <textarea
              v-else-if="field.type === 'textarea'"
              class="delivery-details-input"
              :value="getValue(row, key)"
              :disabled="disabled"
              @input="
                changeField(
                  row,
                  key,
                  field.type,
                  $event
                )
              "
            ></textarea>

            <!-- 通常入力 -->
            <input
              v-else
              class="delivery-details-input"
              :class="{
                'delivery-details-money':
                  field.type === 'money'
              }"
              :type="inputType(field.type)"
              :step="
                field.type === 'decimal'
                  ? 'any'
                  : field.type === 'money'
                    ? '1'
                    : undefined
              "
              :value="getValue(row, key)"
              :disabled="disabled"
              @input="
                changeField(
                  row,
                  key,
                  field.type,
                  $event
                )
              "
            />

          </div>

        </div>

      </div>

    </div>

  </section>
</template>
