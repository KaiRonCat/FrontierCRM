<script setup lang="ts">
import { ref, watch } from "vue";
import { Settings, X, Save } from "@lucide/vue";
import { DEFAULT_COMPANY_TAB_LIMIT } from "../composables/useCompanyTabs";
import "./CompanyTabSettings.css";

const props = defineProps<{
  modelValue: boolean;
  limit: number;
  currentCount: number;
}>();

const emit = defineEmits<{
  (event: "update:modelValue", value: boolean): void;
  (event: "save", value: number): void;
}>();

const inputLimit = ref<number | string>(
  DEFAULT_COMPANY_TAB_LIMIT
);

const errorMessage = ref("");

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      inputLimit.value = props.limit;
      errorMessage.value = "";
    }
  },
  { immediate: true }
);

function close(): void {
  emit("update:modelValue", false);
}

function resetLimit(): void {
  inputLimit.value = DEFAULT_COMPANY_TAB_LIMIT;
  errorMessage.value = "";
}

function save(): void {
  const value = Number(inputLimit.value);

  if (!Number.isSafeInteger(value) || value < 1) {
    errorMessage.value =
      "1以上の整数を入力してください。";
    return;
  }

  emit("save", value);
  close();
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      class="company-tab-settings-overlay"
      @click.self="close"
    >
      <section
        class="company-tab-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="company-tab-settings-title"
      >
        <header class="company-tab-settings-header">
          <h2 id="company-tab-settings-title">
            <!-- アイコン：設定 -->
            <Settings :size="20" aria-hidden="true" />
            会社詳細タブ設定
          </h2>

          <button
            type="button"
            class="company-tab-settings-close"
            aria-label="閉じる"
            @click="close"
          >
            <!-- アイコン：閉じる -->
            <X :size="22" aria-hidden="true" />
          </button>
        </header>

        <form @submit.prevent="save">
          <div class="company-tab-settings-body">
            <div class="company-tab-settings-field">
              <label for="company-tab-limit">
                最大タブ数
              </label>

              <input
                id="company-tab-limit"
                v-model.number="inputLimit"
                type="number"
                min="1"
                step="1"
                required
              />

              <span>件</span>
            </div>

            <div class="company-tab-settings-count">
              現在開いているタブ：{{ currentCount }} 件
            </div>

            <div class="company-tab-settings-description">
              <p>
                推奨設定：{{ DEFAULT_COMPANY_TAB_LIMIT }} 件
              </p>

              <p>
                多数の会社詳細タブを開くと、
                ブラウザやサーバーの負荷が増え、
                動作が重くなる場合があります。
              </p>

              <p>
                上限を現在のタブ数より少なく設定しても、
                既に開いているタブは閉じません。
              </p>

              <p>
                この設定はログインユーザーごとに保存されます。
              </p>
            </div>

            <p
              v-if="errorMessage"
              class="company-tab-settings-error"
              role="alert"
            >
              {{ errorMessage }}
            </p>
          </div>

          <footer class="company-tab-settings-footer">
            <button
              type="button"
              class="company-tab-settings-reset"
              @click="resetLimit"
            >
              初期値に戻す
            </button>

            <div class="company-tab-settings-actions">
              <button
                type="button"
                class="company-tab-settings-cancel"
                @click="close"
              >
                キャンセル
              </button>

              <button
                type="submit"
                class="company-tab-settings-save"
              >
                <!-- アイコン：保存 -->
                <Save :size="18" aria-hidden="true" />
                保存
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  </Teleport>
</template>