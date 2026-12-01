
<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import {
  getEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee as deleteEmployeeApi,
  sendInitialPasswordEmail,
} from "../../../data/adminApi";
import EmployeeModal from "./EmployeeModal.vue";
import "./Employee.css";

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
  deleted?: boolean;
  password_set?: boolean;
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

interface EmployeeListResponse {
  status: string;
  employees: Array<Record<string, unknown> & {
    userId: string;
  }>;
}

interface EmployeeSaveResponse {
  status: string;
  userId: string;
}

interface InitialEmailResponse {
  status: string;
  message?: string;
}

const employees = ref<Employee[]>([]);

const savedScrollY = ref(0);

function saveScrollPosition() {
  savedScrollY.value = window.scrollY;
}

async function restoreScrollPosition() {
  await nextTick();
  window.scrollTo({
    top: savedScrollY.value,
    behavior: "instant",
  });
}

// 登録済み社員の所属営業所から候補を作成
const branchOrder = [
  "00 本社",
  "01 熊本営業所",
  "02 宮崎営業所",
  "03 鹿児島営業所",
];

const branches = computed<Branch[]>(() => {
  const names = [
    ...new Set(
      employees.value
        .map((employee) => employee.branch?.trim() ?? "")
        .filter((name) => name !== "")
    ),
  ];

  names.sort((a, b) => {
    const indexA = branchOrder.indexOf(a);
    const indexB = branchOrder.indexOf(b);

    if (indexA !== -1 && indexB !== -1) {
      return indexA - indexB;
    }

    if (indexA !== -1) return -1;
    if (indexB !== -1) return 1;

    return a.localeCompare(b, "ja");
  });

  return names.map((name) => ({
    id: name,
    name,
  }));
});

const searchText = ref("");
const branchFilter = ref("all");
const statusFilter = ref("active");

const loading = ref(false);
const saving = ref(false);
const sendingEmailUserId = ref<string | null>(null);

const errorMessage = ref("");
const successMessage = ref("");

let successMessageTimer: ReturnType<typeof setTimeout> | null = null;

function showSuccessMessage(message: string) {
  successMessage.value = message;

  if (successMessageTimer) {
    clearTimeout(successMessageTimer);
  }

  successMessageTimer = setTimeout(() => {
    successMessage.value = "";
    successMessageTimer = null;
  }, 3000);
}

const modalVisible = ref(false);
const modalMode = ref<"create" | "edit">("create");
const selectedEmployee = ref<Employee | null>(null);

const roleName = (role?: string) => {
  if (role === "admin") return "管理者";
  if (role === "user") return "一般";
  return role ?? "";
};

const filteredEmployees = computed(() => {
  const keyword = searchText.value.trim().toLowerCase();

  return employees.value.filter((employee) => {
    if (employee.deleted === true) return false;

    if (keyword) {
      const searchable = [
        employee.code,
        employee.name,
        employee.name_short,
        employee.email,
        employee.branch,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (!searchable.includes(keyword)) return false;
    }

    if (
      branchFilter.value !== "all" &&
      employee.branch !== branchFilter.value
    ) {
      return false;
    }

    if (
      statusFilter.value === "active" &&
      employee.enabled !== true
    ) {
      return false;
    }

    if (
      statusFilter.value === "inactive" &&
      employee.enabled !== false
    ) {
      return false;
    }

    return true;
  });
});

// 社員データ読み込み
async function loadData() {
  loading.value = true;
  errorMessage.value = "";

  try {
    const employeeResponse =
      await getEmployees<EmployeeListResponse>();

    const employeeList: Employee[] =
      employeeResponse.employees.map((item) => ({
        id: item.userId,
        code: typeof item.code === "string" ? item.code : "",
        name: typeof item.name === "string" ? item.name : "",
        name_short:
          typeof item.name_short === "string"
            ? item.name_short
            : "",
        branch:
          typeof item.branch === "string"
            ? item.branch
            : "",
        email: typeof item.email === "string" ? item.email : "",
        role: typeof item.role === "string" ? item.role : "",
        enabled: item.enabled === true,
        is_employee: item.is_employee === true,
        deleted: item.deleted === true,
        password_set: item.password_set === true,
      }));

    employeeList.sort((a, b) => {
      const codeA = a.code?.trim() ?? "";
      const codeB = b.code?.trim() ?? "";

      if (!codeA && !codeB) return 0;
      if (!codeA) return 1;
      if (!codeB) return -1;

      return codeA.localeCompare(codeB, "ja", {
        numeric: true,
      });
    });

    employees.value = employeeList;
  } catch (error) {
    console.error("社員データ読み込みエラー:", error);
    errorMessage.value =
      error instanceof Error
        ? error.message
        : "社員データの読み込みに失敗しました。";
  } finally {
    loading.value = false;
  }
}

// 新規登録モーダル
function openCreateModal() {
  successMessage.value = "";
  errorMessage.value = "";
  selectedEmployee.value = null;
  modalMode.value = "create";
  modalVisible.value = true;
}

// 編集モーダル
function openEditModal(employee: Employee) {
  successMessage.value = "";
  errorMessage.value = "";
  selectedEmployee.value = { ...employee };
  modalMode.value = "edit";
  modalVisible.value = true;
}

// モーダルを閉じる
function closeModal() {
  if (saving.value) return;

  modalVisible.value = false;
  selectedEmployee.value = null;
}

// 社員情報保存
async function saveEmployee(form: EmployeeForm) {
  if (saving.value) return;

  saving.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  try {
    if (modalMode.value === "create") {
      await createEmployee<EmployeeSaveResponse>(form);
    } else {
      if (!selectedEmployee.value) {
        throw new Error("編集対象の社員が指定されていません。");
      }

      await updateEmployee<EmployeeSaveResponse>(
        selectedEmployee.value.id,
        form
      );
    }

    modalVisible.value = false;
    selectedEmployee.value = null;

    if (modalMode.value === "edit") {
      saveScrollPosition();
    }

    await loadData();

    if (modalMode.value === "edit") {
      await restoreScrollPosition();
    }
  } catch (error) {
    console.error("社員情報保存エラー:", error);
    errorMessage.value =
      error instanceof Error
        ? error.message
        : "社員情報の保存に失敗しました。";
  } finally {
    saving.value = false;
  }
}

// 初回パスワード設定案内メール送信
async function sendPasswordEmail(employee: Employee) {
  if (sendingEmailUserId.value) return;

  if (!employee.email) {
    errorMessage.value = "メールアドレスが登録されていません。";
    return;
  }

  if (employee.password_set === true) {
    errorMessage.value = "この社員はパスワード設定済みです。";
    return;
  }

  const employeeName = employee.name || employee.code || "この社員";

  const confirmed = window.confirm(
    `${employeeName} さんに初回パスワード設定案内メールを送信します。\n\n送信先：${employee.email}\n\nよろしいですか？`
  );

  if (!confirmed) return;

  sendingEmailUserId.value = employee.id;
  errorMessage.value = "";
  successMessage.value = "";

  try {
    await sendInitialPasswordEmail<InitialEmailResponse>(
      employee.id
    );

    showSuccessMessage(
      `${employeeName} さんに初回パスワード設定案内メールを送信しました。`
    );

    await loadData();
  } catch (error) {
    console.error("初回案内メール送信エラー:", error);

    errorMessage.value =
      error instanceof Error
        ? error.message
        : "初回案内メールの送信に失敗しました。";
  } finally {
    sendingEmailUserId.value = null;
  }
}

// 論理削除
async function deleteEmployee(employeeId: string) {
  if (saving.value) return;

  saving.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  try {
    await deleteEmployeeApi<EmployeeSaveResponse>(employeeId);

    modalVisible.value = false;
    selectedEmployee.value = null;

    await loadData();
  } catch (error) {
    console.error("社員削除エラー:", error);
    errorMessage.value =
      error instanceof Error
        ? error.message
        : "社員の削除に失敗しました。";
  } finally {
    saving.value = false;
  }
}

onUnmounted(() => {
  if (successMessageTimer) {
    clearTimeout(successMessageTimer);
  }
});

onMounted(() => {
  loadData();
});
</script>

<template>
  <div class="employee-page">
    <div class="employee-heading">
      <div>
        <h1>社員管理</h1>
        <p>社員情報の登録・編集を行います。</p>
      </div>

      <div class="employee-heading-actions">
        <button
          type="button"
          class="add-button"
          @click="openCreateModal"
        >
          ＋ 新規登録
        </button>
      </div>
    </div>

    <div class="employee-panel">
      <div v-if="errorMessage" class="error-message">
        {{ errorMessage }}
      </div>

      <div v-if="successMessage" class="success-message">
        {{ successMessage }}
      </div>

      <div class="employee-toolbar">
        <input
          v-model="searchText"
          type="text"
          class="search-input"
          placeholder="社員CD・氏名・省略名・メールアドレスで検索"
        />

        <select
          v-model="branchFilter"
          class="filter-select branch-select"
        >
          <option value="all">すべての営業所</option>
          <option
            v-for="branch in branches"
            :key="branch.id"
            :value="branch.name"
          >
            {{ branch.name }}
          </option>
        </select>

        <select
          v-model="statusFilter"
          class="filter-select status-select"
        >
          <option value="active">在籍</option>
          <option value="inactive">退職</option>
          <option value="all">すべて</option>
        </select>
      </div>

      <div v-if="loading" class="loading-message">
        読み込み中...
      </div>

      <div v-else class="employee-table-wrapper">
        <table class="employee-table">
          <thead>
            <tr>
              <th>社員CD</th>
              <th>氏名</th>
              <th>省略名</th>
              <th>営業所</th>
              <th>メールアドレス</th>
              <th>権限</th>
              <th>在籍</th>
              <th>初回案内</th>
              <th>編集</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="employee in filteredEmployees"
              :key="employee.id"
              @dblclick="openEditModal(employee)"
            >
              <td>{{ employee.code }}</td>
              <td>{{ employee.name }}</td>
              <td>{{ employee.name_short }}</td>
              <td>{{ employee.branch }}</td>
              <td>{{ employee.email }}</td>
              <td>{{ roleName(employee.role) }}</td>

              <td>
                <span
                  class="status-label"
                  :class="employee.enabled ? 'active' : 'inactive'"
                >
                  {{ employee.enabled ? "在籍" : "退職" }}
                </span>
              </td>

              <td>
                <button
                  v-if="employee.email && employee.password_set !== true"
                  type="button"
                  class="email-button"
                  :disabled="sendingEmailUserId !== null"
                  :title="
                    sendingEmailUserId === employee.id
                      ? '送信中'
                      : '初回パスワード設定案内メールを送信'
                  "
                  @click.stop="sendPasswordEmail(employee)"
                >
                  <span v-if="sendingEmailUserId === employee.id">
                    送信中...
                  </span>

                  <svg
                    v-else
                    xmlns="http://www.w3.org/2000/svg"
                    width="19"
                    height="19"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m22 2-7 20-4-9-9-4Z" />
                    <path d="M22 2 11 13" />
                  </svg>
                </button>

                <span
                  v-else-if="employee.password_set === true"
                  class="password-set-label"
                >
                  設定済み
                </span>

                <span v-else>－</span>
              </td>

              <td>
                <button
                  type="button"
                  class="edit-button"
                  title="社員情報を編集"
                  aria-label="社員情報を編集"
                  @click="openEditModal(employee)"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="19"
                    height="19"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 20h9" />
                    <path
                      d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"
                    />
                  </svg>
                </button>
              </td>
            </tr>

            <tr v-if="filteredEmployees.length === 0">
              <td colspan="9" class="empty-message">
                該当する社員はいません。
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="employee-count">
        {{ filteredEmployees.length }} 件
      </div>
    </div>

    <EmployeeModal
      :visible="modalVisible"
      :mode="modalMode"
      :employee="selectedEmployee"
      :branches="branches"
      :saving="saving"
      @close="closeModal"
      @save="saveEmployee"
      @delete="deleteEmployee"
    />
  </div>
</template>
