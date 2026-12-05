<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";

// Lucideアイコン
import {
  X,           // モーダルを閉じる
  ChevronDown, // 営業所一覧を表示
  Trash2,      // 削除
  Save,        // 保存
} from "@lucide/vue";

import "./EmployeeModal.css";

interface Employee {
  id: string;
  code?: string;
  name?: string;
  name_short?: string;
  branch?: string;
  email?: string;
  role?: string;
  enabled?: boolean;
  is_employee?: boolean;
}

interface Branch {
  id: string;
  name: string;
}

interface EmployeeForm {
  code: string;
  name: string;
  name_short: string;
  branch: string;
  email: string;
  role: string;
  enabled: boolean;
  is_employee: boolean;
}

const props = defineProps<{
  visible: boolean;
  mode: "create" | "edit";
  employee: Employee | null;
  branches: Branch[];
  saving: boolean;
}>();

const emit = defineEmits<{
  close: [];
  save: [form: EmployeeForm];
  delete: [employeeId: string];
}>();

const form = reactive<EmployeeForm>({
  code: "",
  name: "",
  name_short: "",
  branch: "",
  email: "",
  role: "user",
  enabled: true,
  is_employee: true,
});

const showDeleteConfirm = reactive({
  value: false,
});

const branchDropdownOpen = ref(false);
const showAllBranches = ref(true);

// 営業所マスターの表示順で候補を作成
const allBranchNames = computed(() => {
  return [
    ...new Set(
      props.branches
        .map((branch) => branch.name.trim())
        .filter((name) => name !== "")
    ),
  ];
});

// 表示する候補
const visibleBranchOptions = computed(() => {
  if (showAllBranches.value) {
    return allBranchNames.value;
  }

  const keyword = form.branch.trim().toLocaleLowerCase();

  if (!keyword) {
    return allBranchNames.value;
  }

  return allBranchNames.value.filter((name) =>
    name.toLocaleLowerCase().includes(keyword)
  );
});

function openBranchDropdown() {
  showAllBranches.value = true;
  branchDropdownOpen.value = true;
}

function filterBranchOptions() {
  showAllBranches.value = false;
  branchDropdownOpen.value = true;
}

function selectBranch(name: string) {
  form.branch = name;
  branchDropdownOpen.value = false;
}

function closeBranchDropdown() {
  branchDropdownOpen.value = false;
}

watch(
  () => [props.visible, props.employee, props.mode],
  () => {
    showDeleteConfirm.value = false;
    branchDropdownOpen.value = false;
    showAllBranches.value = true;

    if (props.mode === "edit" && props.employee) {
      form.code = props.employee.code ?? "";
      form.name = props.employee.name ?? "";
      form.name_short = props.employee.name_short ?? "";
      form.branch = props.employee.branch ?? "";
      form.email = props.employee.email ?? "";
      form.role = props.employee.role || "user";
      form.enabled = props.employee.enabled ?? true;
      form.is_employee = props.employee.is_employee ?? true;
    } else {
      form.code = "";
      form.name = "";
      form.name_short = "";
      form.branch = "";
      form.email = "";
      form.role = "user";
      form.enabled = true;
      form.is_employee = true;
    }
  },
  { immediate: true }
);

function closeModal() {
  if (props.saving) return;
  showDeleteConfirm.value = false;
  emit("close");
}

function saveEmployee() {
  if (props.saving) return;

  emit("save", {
    code: form.code.trim(),
    name: form.name.trim(),
    name_short: form.name_short.trim(),
    branch: form.branch.trim(),
    email: form.email.trim(),
    role: form.role,
    enabled: form.enabled,
    is_employee: form.is_employee,
  });
}

function requestDelete() {
  showDeleteConfirm.value = true;
}

function cancelDelete() {
  showDeleteConfirm.value = false;
}

function confirmDelete() {
  if (props.saving || !props.employee) return;

  emit("delete", props.employee.id);
}
</script>

<template>
  <div
    v-if="visible"
    class="employee-modal-overlay"
    @click.self="closeModal"
  >
    <div
      class="employee-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="employee-modal-title"
    >
      <div class="employee-modal-header">
        <h2 id="employee-modal-title">
          {{ mode === "create" ? "社員登録" : "社員編集" }}
        </h2>

        <button
          type="button"
          class="employee-modal-close"
          aria-label="閉じる"
          :disabled="saving"
          @click="closeModal"
        >
          <!-- アイコン：モーダルを閉じる -->
          <X
            :size="24"
            aria-hidden="true"
          />
        </button>
      </div>

      <form
        class="employee-modal-form"
        @submit.prevent="saveEmployee"
      >
        <div class="employee-form-grid">
          <!-- 社員CD -->
          <div class="employee-form-field">
            <label for="employee-code">社員CD</label>
            <input
              id="employee-code"
              v-model="form.code"
              type="text"
            />
          </div>

          <!-- 営業所 -->
          <div class="employee-form-field">
            <label for="employee-branch">営業所</label>

            <div class="employee-branch-combobox">
              <input
                id="employee-branch"
                v-model="form.branch"
                type="text"
                placeholder="営業所名を入力・選択"
                autocomplete="off"
                :disabled="saving"
                aria-haspopup="listbox"
                :aria-expanded="branchDropdownOpen"
                @focus="openBranchDropdown"
                @click="openBranchDropdown"
                @input="filterBranchOptions"
                @blur="closeBranchDropdown"
                @keydown.esc="closeBranchDropdown"
              />

              <button
                type="button"
                class="employee-branch-toggle"
                aria-label="営業所一覧を表示"
                :disabled="saving"
                @mousedown.prevent
                @click="openBranchDropdown"
              >
                <!-- アイコン：営業所一覧を表示 -->
                <ChevronDown
                  :size="18"
                  aria-hidden="true"
                />
              </button>

              <div
                v-if="branchDropdownOpen"
                class="employee-branch-dropdown"
                role="listbox"
              >
                <button
                  v-for="branchName in visibleBranchOptions"
                  :key="branchName"
                  type="button"
                  class="employee-branch-option"
                  role="option"
                  :aria-selected="form.branch === branchName"
                  @mousedown.prevent
                  @click="selectBranch(branchName)"
                >
                  {{ branchName }}
                </button>

                <div
                  v-if="visibleBranchOptions.length === 0"
                  class="employee-branch-empty"
                >
                  該当する営業所はありません。入力した名称をそのまま使用できます。
                </div>
              </div>
            </div>
          </div>

          <!-- 氏名 -->
          <div class="employee-form-field">
            <label for="employee-name">氏名</label>
            <input
              id="employee-name"
              v-model="form.name"
              type="text"
            />
          </div>

          <!-- 省略名 -->
          <div class="employee-form-field">
            <label for="employee-name-short">省略名</label>
            <input
              id="employee-name-short"
              v-model="form.name_short"
              type="text"
            />
          </div>

          <!-- メールアドレス -->
          <div class="employee-form-field full-width">
            <label for="employee-email">メールアドレス</label>
            <input
              id="employee-email"
              v-model="form.email"
              type="email"
              autocomplete="off"
            />
          </div>

          <!-- 権限 -->
          <div class="employee-form-field">
            <label for="employee-role">権限</label>
            <select
              id="employee-role"
              v-model="form.role"
            >
              <option value="user">一般</option>
              <option value="admin">管理者</option>
            </select>
          </div>

          <!-- 在籍状況 -->
          <div class="employee-form-field">
            <label for="employee-enabled">在籍状況</label>
            <select
              id="employee-enabled"
              v-model="form.enabled"
            >
              <option :value="true">在籍</option>
              <option :value="false">退職</option>
            </select>
          </div>

          <!-- 表示／非表示 -->
          <div class="employee-form-field">
            <label for="employee-is-employee">社員選択の表示</label>
            <select
              id="employee-is-employee"
              v-model="form.is_employee"
            >
              <option :value="true">表示</option>
              <option :value="false">非表示</option>
            </select>
          </div>
        </div>

        <!-- 削除確認 -->
        <div
          v-if="showDeleteConfirm.value"
          class="employee-delete-confirm"
        >
          <p>
            「{{ employee?.name }}」を削除しますか？
          </p>
          <p>
            この操作は論理削除です。通常の一覧には表示されなくなります。
          </p>

          <div class="employee-delete-confirm-actions">
            <button
              type="button"
              class="employee-cancel-button"
              :disabled="saving"
              @click="cancelDelete"
            >
              戻る
            </button>

            <button
              type="button"
              class="employee-delete-button"
              :disabled="saving"
              @click="confirmDelete"
            >
              <!-- アイコン：削除確認のゴミ箱 -->
              <Trash2
                :size="16"
                aria-hidden="true"
              />
              削除する
            </button>
          </div>
        </div>

        <!-- モーダル下部 -->
        <div class="employee-modal-footer">
          <button
            v-if="mode === 'edit' && !showDeleteConfirm.value"
            type="button"
            class="employee-delete-button"
            :disabled="saving"
            @click="requestDelete"
          >
            <!-- アイコン：社員削除のゴミ箱 -->
            <Trash2
              :size="16"
              aria-hidden="true"
            />
             削除
          </button>

          <span v-else class="employee-footer-spacer"></span>

          <div class="employee-modal-footer-right">
            <button
              type="button"
              class="employee-cancel-button"
              :disabled="saving"
              @click="closeModal"
            >
              キャンセル
            </button>

            <button
              type="submit"
              class="employee-save-button"
              :disabled="saving || showDeleteConfirm.value"
            >

            <!-- アイコン：保存 -->
            <Save
              :size="16"
              aria-hidden="true"
            />

            {{ saving ? "保存中..." : "保存" }}
            
            </button>
          </div>
        </div>
      </form>
    </div>
  </div>
</template>