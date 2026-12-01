
<script setup lang="ts">
import { ref, watch } from "vue";
import "./DeliveryModal.css";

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

const props = defineProps<{
  visible: boolean;
  category: Delivery | null;
  saving: boolean;
}>();

const emit = defineEmits<{
  close: [];
  save: [form: Delivery];
}>();

const form = ref<Delivery | null>(null);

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

watch(
  () => [props.visible, props.category] as const,
  ([visible, category]) => {
    if (visible && category) {
      form.value = { ...category };
    } else {
      form.value = null;
    }
  },
  { immediate: true }
);

const setFlag = (key: FlagKey, checked: boolean) => {
  if (!form.value) return;
  form.value[key] = checked;
};

const close = () => {
  if (props.saving) return;
  emit("close");
};

const save = () => {
  if (!form.value || props.saving) return;

  emit("save", {
    ...form.value,
    category_name: form.value.category_name.trim(),
    sort_no: Number(form.value.sort_no),
  });
};
</script>

<template>
  <div
    v-if="visible && form"
    class="delivery-modal-overlay"
    @click.self="close"
  >
    <section
      class="delivery-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delivery-modal-title"
    >
      <header class="delivery-modal-header">
        <h2 id="delivery-modal-title">納品分類の編集</h2>

        <button
          type="button"
          class="delivery-modal-close"
          aria-label="閉じる"
          :disabled="saving"
          @click="close"
        >
          ×
        </button>
      </header>

      <div class="delivery-modal-body">
        <div class="delivery-basic">
          <label class="delivery-field">
            <span>分類名</span>
            <input
              v-model="form.category_name"
              type="text"
              maxlength="50"
              :disabled="saving"
            />
          </label>

          <label class="delivery-field">
            <span>表示順</span>
            <input
              v-model.number="form.sort_no"
              type="number"
              min="1"
              step="1"
              :disabled="saving"
            />
          </label>
        </div>

        <div class="delivery-fields">
          <h3>入力項目の表示設定</h3>
          <p>
            チェックを入れた項目を納品物の入力画面に表示します。
          </p>

          <div class="delivery-check-list">
            <label
              v-for="field in fields"
              :key="field.key"
              class="delivery-check"
            >
              <input
                type="checkbox"
                :checked="form[field.key]"
                :disabled="saving"
                @change="
                  setFlag(
                    field.key,
                    ($event.target as HTMLInputElement).checked
                  )
                "
              />
              <span>{{ field.label }}</span>
            </label>
          </div>
        </div>
      </div>

      <footer class="delivery-modal-footer">
        <button
          type="button"
          class="delivery-cancel"
          :disabled="saving"
          @click="close"
        >
          キャンセル
        </button>

        <button
          type="button"
          class="delivery-save"
          :disabled="
            saving ||
            !form.category_name.trim() ||
            !Number.isInteger(Number(form.sort_no)) ||
            Number(form.sort_no) < 1
          "
          @click="save"
        >
          {{ saving ? "保存中..." : "保存" }}
        </button>
      </footer>
    </section>
  </div>
</template>
