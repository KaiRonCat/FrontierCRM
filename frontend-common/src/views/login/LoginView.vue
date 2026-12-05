<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { auth, db } from "../../firebase";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import "./login.css";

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
  }

  message.value =
    "該当するアカウントがある場合、パスワード再設定メールを送信しました。メールをご確認ください。";
  resetDisabled.value = false;
}

onMounted(() => {
  unsubscribe = onAuthStateChanged(auth, async (user) => {
    if (!user) {
      return;
    }

    const shouldRecordLogin = loginRequested;
    loginRequested = false;
    message.value = "社員情報を確認しています...";

    try {
      // 1. Firebase UIDをドキュメントIDとしてアカウント情報を取得
      const accountRef = doc(db, "user_accounts", user.uid);
      const accountSnapshot = await getDoc(accountRef);

      if (!accountSnapshot.exists()) {
        await signOut(auth);
        message.value =
          "ログインアカウントが登録されていません。\n管理者にお問い合わせください。";
        return;
      }

      const account = accountSnapshot.data();

      // 2. アカウント情報から社員マスターのIDを取得
      const userId = account.user_id;

      if (typeof userId !== "string" || !userId.trim()) {
        throw new Error("社員マスターとの紐付け情報がありません。");
      }

      // 3. usersから社員情報を取得
      const employeeRef = doc(db, "users", userId);
      const employeeSnapshot = await getDoc(employeeRef);

      if (!employeeSnapshot.exists()) {
        await signOut(auth);
        message.value =
          "社員情報が登録されていません。\n管理者にお問い合わせください。";
        return;
      }

      const employee = employeeSnapshot.data();

      if (employee.enabled !== true) {
        await signOut(auth);
        message.value =
          "このアカウントは利用できません。\n管理者にお問い合わせください。";
        return;
      }

      if (
        typeof employee.name !== "string" ||
        !employee.name.trim()
      ) {
        throw new Error("社員名が登録されていません。");
      }

      const userName = employee.name;

      const branch =
        typeof employee.branch === "string" ? employee.branch : "";

      const nameShort =
        typeof employee.name_short === "string"
          ? employee.name_short
          : "";
      const role = account.role;

      if (
        typeof role !== "string" ||
        !role.trim()
      ) {
        throw new Error("社員情報またはアカウント情報が不足しています。");
      }

      // 4. 初回ログイン日時・初回パスワード設定確認日時を記録
      if (
        shouldRecordLogin &&
        (!account.first_login_at || !account.password_set_at)
      ) {
        await updateDoc(accountRef, {
          ...(account.first_login_at
            ? {}
            : { first_login_at: serverTimestamp() }),
          ...(account.password_set_at
            ? {}
            : { password_set_at: serverTimestamp() }),
          });
      }

      // 5. ログイン履歴を記録
      if (shouldRecordLogin) {
        await addDoc(collection(db, "user_login_history"), {
          user_id: userId,
          user_name: userName,
          login_at: serverTimestamp(),
        });
      }

      message.value = "";

      emit("login-success", {
        userId,
        userName,
        nameShort,
        branch,
        email: user.email ?? "",
        role,
      });
    } catch (error) {
      console.error("社員情報確認・ログイン履歴保存エラー:", error);
      await signOut(auth);
      message.value =
        "ログイン情報を確認・保存できませんでした。\n管理者にお問い合わせください。";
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
