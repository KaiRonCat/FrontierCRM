
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { auth } from "../../firebase";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from "firebase/auth";
import {
  getCurrentUser,
  recordLoginHistory,
} from "../../data/adminApi";
import "./login.css";

interface LoginUser {
  userId: string | number;
  userName: string;
  nameShort: string;
  branch: string;
  email: string;
  role: string;
  mustChangePwd: boolean;
  firstLoginAt: string | null;
}

const email = ref("");
const password = ref("");
const message = ref("");
const loginDisabled = ref(false);
const resetDisabled = ref(false);

const emit = defineEmits<{
  (event: "login-success", user: {
    userId: string;
    userName: string;
    nameShort: string;
    branch: string;
    email: string;
    role: string;
  }): void;
}>();

let loginRequested = false;
let processingAuth = false;
let unsubscribe: (() => void) | null = null;

async function handleLogin(): Promise<void> {
  message.value = "ログインしています...";
  loginDisabled.value = true;
  loginRequested = true;

  try {
    await signInWithEmailAndPassword(
      auth,
      email.value.trim(),
      password.value
    );
    password.value = "";
  } catch (error) {
    console.error("ログインエラー:", error);
    loginRequested = false;
    message.value =
      "ログインできませんでした。\nメールアドレスとパスワードを確認してください。";
  } finally {
    loginDisabled.value = false;
  }
}

async function handlePasswordReset(): Promise<void> {
  const address = email.value.trim();

  if (!address) {
    message.value = "先にメールアドレスを入力してください。";
    return;
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailPattern.test(address)) {
    message.value = "メールアドレスの形式を確認してください。";
    return;
  }

  message.value = "送信しています...";
  resetDisabled.value = true;

  try {
    await sendPasswordResetEmail(auth, address);
  } catch (error) {
    console.error("パスワード再設定メール送信エラー:", error);
  } finally {
    message.value =
      "該当するアカウントがある場合、パスワード再設定メールを送信しました。メールをご確認ください。";
    resetDisabled.value = false;
  }
}

onMounted(() => {
  unsubscribe = onAuthStateChanged(auth, async (user) => {
    if (!user || processingAuth) {
      return;
    }

    processingAuth = true;

    const shouldRecordLogin = loginRequested;
    loginRequested = false;
    message.value = "社員情報を確認しています...";

    try {
      const result = await getCurrentUser<{
        user: LoginUser;
      }>();

      const employee = result.user;

      if (
        !employee ||
        employee.userId === undefined ||
        !employee.userName?.trim() ||
        !employee.role?.trim()
      ) {
        throw new Error("社員情報が不足しています。");
      }

      if (shouldRecordLogin) {
        await recordLoginHistory();
      }

      message.value = "";

      emit("login-success", {
        userId: String(employee.userId),
        userName: employee.userName,
        nameShort: employee.nameShort ?? "",
        branch: employee.branch ?? "",
        email: employee.email || user.email || "",
        role: employee.role,
      });
    } catch (error) {
      console.error("社員情報確認・ログイン処理エラー:", error);

      await signOut(auth);

      message.value =
        "ログイン情報を確認・保存できませんでした。\n管理者にお問い合わせください。";
    } finally {
      processingAuth = false;
    }
  });
});

onUnmounted(() => {
  unsubscribe?.();
});
</script>

<template>
  <main class="login-container">
    <div class="company-brand">
      <img
        class="company-logo"
        src="/images/favicon.png"
        alt="会社ロゴ"
      />
      <span class="company-name">フロンティア株式会社</span>
    </div>

    <section id="login-area">
      <form @submit.prevent="handleLogin">
        <div>
          <label for="email">メールアドレス</label>
          <input
            id="email"
            v-model="email"
            type="email"
            autocomplete="username"
            required
          />
        </div>

        <div>
          <label for="password">パスワード</label>
          <input
            id="password"
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
          />
        </div>

        <button type="submit" :disabled="loginDisabled">
          ログイン
        </button>
      </form>

      <button
        type="button"
        class="text-button"
        :disabled="resetDisabled"
        @click="handlePasswordReset"
      >
        パスワードを忘れたときはこちら
      </button>
    </section>

    <p id="message" role="status">{{ message }}</p>
  </main>
</template>
