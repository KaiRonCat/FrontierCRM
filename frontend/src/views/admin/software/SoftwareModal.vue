
<script setup lang="ts">
import { reactive, watch } from "vue";
import "./SoftwareModal.css";

type SoftwarePurpose = "整備" | "鈑金" | "両方";

interface Software {
  id: string;
  maker?: string;
  code?: string | number;
  name?: string;
  name_short?: string;
  type?: string;
  purpose?: string;
  sort_no?: number;
}

interface SoftwareForm {
  maker: string;
  code: number;
  name: string;
  name_short: string;
  type: string;
  purpose: SoftwarePurpose;
  sort_no: number;
}

const props = withDefaults(
  defineProps<{
    visible: boolean;
    mode: "create" | "edit";
    software: Software | null;
    saving: boolean;
    nextSortNo?: number;
  }>(),
  {
    nextSortNo: 1,
  },
);

const emit = defineEmits<{
  (event: "close"): void;
  (event: "save", form: SoftwareForm): void;
  (event: "delete", id: string): void;
}>();

const form = reactive<SoftwareForm>({
  maker: "",
  code: 1,
  name: "",
  name_short: "",
  type: "他社",
  purpose: "整備",
  sort_no: 1,
});

const deleteConfirm = reactive({
  visible: false,
});

function resetForm() {
  form.maker = "";
  form.code = 1;
  form.name = "";
  form.name_short = "";
  form.type = "他社";
  form.purpose = "整備";
  form.sort_no = props.nextSortNo;
  deleteConfirm.visible = false;
}

function setEditForm(software: Software) {
  form.maker = software.maker ?? "";
  form.code = Number(software.code ?? 1);
  form.name = software.name ?? "";
  form.name_short = software.name_short ?? "";
  form.type = software.type || "他社";

  if (
    software.purpose === "整備" ||
    software.purpose === "鈑金" ||
    software.purpose === "両方"
  ) {
    form.purpose = software.purpose;
  } else {
    form.purpose = "両方";
  }

  form.sort_no = Number(software.sort_no ?? 1);
  deleteConfirm.visible = false;
}

watch(
  () => [
    props.visible,
    props.mode,
    props.software,
    props.nextSortNo,
  ] as const,
  ([visible, mode, software]) => {
    if (!visible) {
      return;
    }

    if (mode === "edit" && software) {
      setEditForm(software);
    } else {
      resetForm();
    }
  },
  { immediate: true },
);

function close() {
  if (props.saving) {
    return;
  }

  emit("close");
}

function updateSortNo(event: Event) {
  const target = event.target as HTMLInputElement;
  const value = target.value;

  form.sort_no = value === "" ? 0 : Number(value);
}

function save() {
  if (props.saving) {
    return;
  }

  emit("save", {
    maker: form.maker.trim(),
    code: Number(form.code),
    name: form.name.trim(),
    name_short: form.name_short.trim(),
    type: form.type,
    purpose: form.purpose,
    sort_no: Number(form.sort_no),
  });
}

function requestDelete() {
  if (props.saving || !props.software?.id) {
    return;
  }

  deleteConfirm.visible = true;
}

function cancelDelete() {
  deleteConfirm.visible = false;
}

function deleteSoftware() {
  if (props.saving || !props.software?.id) {
    return;
  }

  emit("delete", props.software.id);
}
</script>

<template>
  <div
    v-if="visible"
    class="software-modal-overlay"
    @click.self="close"
    @keydown.esc="close"
  >
    <section
      class="software-modal"
      role="dialog"
      aria-modal="true"
      :aria-label="mode === 'create' ? 'ソフトウェア登録' : 'ソフトウェア編集'"
    >
      <header class="software-modal-header">
        <div class="software-modal-title-group">
          <div class="software-modal-title-icon">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              width="21"
              height="21"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M7 8h10M7 12h10M7 16h5" />
            </svg>
          </div>
          <div>
            <h3>
              {{ mode === "create" ? "ソフトウェア登録" : "ソフトウェア編集" }}
            </h3>
            <p>
              {{ mode === "create" ? "新しいソフトウェアを登録します" : "登録内容を確認・変更します" }}
            </p>
          </div>
        </div>

        <button
          type="button"
          class="software-modal-close"
          aria-label="閉じる"
          :disabled="saving"
          @click="close"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
          >
            <path d="m18 6-12 12M6 6l12 12" />
          </svg>
        </button>
      </header>

      <div class="software-modal-body">
        <div class="software-modal-section-title">
          <span class="software-modal-section-mark"></span>
          基本情報
        </div>

        <div class="software-modal-form">
          <div class="software-modal-field">
            <label for="software-modal-maker">メーカー</label>
            <input
              id="software-modal-maker"
              v-model="form.maker"
              type="text"
              autocomplete="off"
              placeholder="メーカー名を入力"
            />
          </div>

          <div class="software-modal-field">
            <label for="software-modal-code">区分</label>
            <select
              id="software-modal-code"
              v-model.number="form.code"
            >
              <option :value="1">ソフト</option>
              <option :value="2">ソフト外</option>
            </select>
          </div>

          <div class="software-modal-field">
            <label for="software-modal-type">製品種別</label>
            <select
              id="software-modal-type"
              v-model="form.type"
            >
              <option value="自社製品">自社製品</option>
              <option value="他社">他社</option>
            </select>
          </div>

          <div class="software-modal-field software-modal-field-full">
            <label for="software-modal-name">正式名称</label>
            <input
              id="software-modal-name"
              v-model="form.name"
              type="text"
              autocomplete="off"
              placeholder="ソフトウェアの正式名称を入力"
            />
          </div>

          <div class="software-modal-field">
            <label for="software-modal-short-name">略称</label>
            <input
              id="software-modal-short-name"
              v-model="form.name_short"
              type="text"
              autocomplete="off"
              placeholder="略称を入力"
            />
          </div>

          <div class="software-modal-field">
            <label for="software-modal-purpose">用途</label>
            <select
              id="software-modal-purpose"
              v-model="form.purpose"
            >
              <option value="整備">整備</option>
              <option value="鈑金">鈑金</option>
              <option value="両方">両方</option>
            </select>
          </div>

          <div class="software-modal-field">
            <label for="software-modal-sort-no">表示順</label>
            <input
              id="software-modal-sort-no"
              :value="String(form.sort_no).padStart(2, '0')"
              type="text"
              inputmode="numeric"
              @input="updateSortNo"
            />
          </div>
        </div>

        <div
          v-if="deleteConfirm.visible"
          class="software-modal-delete-confirm"
        >
          <div class="software-modal-delete-icon">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              width="23"
              height="23"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6" />
              <path d="M10 11v5M14 11v5" />
            </svg>
          </div>

          <div class="software-modal-delete-message">
            <p class="software-modal-delete-title">
              このソフトウェアを削除しますか？
            </p>
            <p>
              削除したデータは通常の一覧には表示されなくなります。
            </p>
          </div>

          <div class="software-modal-delete-actions">
            <button
              type="button"
              class="software-modal-cancel-button"
              :disabled="saving"
              @click="cancelDelete"
            >
              戻る
            </button>

            <button
              type="button"
              class="software-modal-delete-button"
              :disabled="saving"
              @click="deleteSoftware"
            >
              削除する
            </button>
          </div>
        </div>
      </div>

      <footer class="software-modal-footer">
        <button
          v-if="mode === 'edit' && !deleteConfirm.visible"
          type="button"
          class="software-modal-delete-button software-modal-delete-trigger"
          :disabled="saving"
          @click="requestDelete"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            width="17"
            height="17"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6" />
            <path d="M10 11v5M14 11v5" />
          </svg>
          削除
        </button>

        <div class="software-modal-footer-spacer"></div>

        <button
          type="button"
          class="software-modal-cancel-button"
          :disabled="saving"
          @click="close"
        >
          キャンセル
        </button>

        <button
          type="button"
          class="software-modal-save-button"
          :disabled="saving || deleteConfirm.visible"
          @click="save"
        >
          <svg
            v-if="!saving"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            width="17"
            height="17"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
            <path d="M17 21v-8H7v8M7 3v5h8" />
          </svg>
          {{ saving ? "保存中..." : "保存" }}
        </button>
      </footer>
    </section>
  </div>
</template>
