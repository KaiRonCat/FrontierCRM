
<script setup lang="ts">
import { ref, watch } from "vue";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
} from "firebase/auth";
import { auth } from "../firebase";
import "./ReauthModal.css";

const props = defineProps<{
  modelValue: boolean;
  email: string;
}>();

const emit = defineEmits<{
  (event: "update:modelValue", value: boolean): void;
  (event: "success"): void;
}>();

const password = ref("");
const message = ref("");
const processing = ref(false);

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) {
      password.value = "";
      message.value = "";
    }
  }
);

async function handleReauthentication(): Promise<void> {
  const user = auth.currentUser;

  if (!user || !props.email) {
    message.value = "ログイン情報を確認できません。";
    return;
  }

  if (!password.value) {
    message.value = "パスワードを入力してください。";
    return;
  }

  processing.value = true;
  message.value = "";

  try {
    const credential = EmailAuthProvider.credential(
      props.email,
      password.value
    );

    await reauthenticateWithCredential(user, credential);

    password.value = "";
    emit("success");
  } catch (error) {
    console.error("再認証エラー:", error);
    message.value =
      "認証できませんでした。パスワードを確認してください。";
  } finally {
    processing.value = false;
  }
}

function handleCancel(): void {
  password.value = "";
  message.value = "";
  emit("update:modelValue", false);
}
</script>

<template>
  <div
    v-if="modelValue"
    class="reauth-overlay"
    role="dialog"
    aria-modal="true"
    aria-labelledby="reauth-title"
  >
    <section class="reauth-modal">
      <h2 id="reauth-title">再認証が必要です</h2>

      <p>作業を続けるにはパスワードを入力してください。</p>

      <form @submit.prevent="handleReauthentication">
        <label for="reauth-password">パスワード</label>

        <input
          id="reauth-password"
          v-model="password"
          type="password"
          autocomplete="current-password"
          required
        />

        <p v-if="message" class="reauth-error" role="alert">
          {{ message }}
        </p>

        <div class="reauth-actions">
          <button
            type="button"
            class="reauth-cancel"
            :disabled="processing"
            @click="handleCancel"
          >
            キャンセル
          </button>

          <button
            type="submit"
            class="reauth-submit"
            :disabled="processing"
          >
            {{ processing ? "確認中..." : "認証する" }}
          </button>
        </div>
      </form>
    </section>
  </div>
</template>
