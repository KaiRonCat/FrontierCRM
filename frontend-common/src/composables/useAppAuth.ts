import {
  ref,
  onMounted,
  onBeforeUnmount,
} from "vue";

import {
  onAuthStateChanged,
  signOut,
  type User,
} from "firebase/auth";

import {
  addDoc,
  collection,
  serverTimestamp,
} from "firebase/firestore";

import { auth, db } from "../firebase";

export interface LoginUser {
  userId: string;
  userName: string;
  nameShort: string;
  branch: string;
  email: string;
  role: string;
}

interface AppAuthOptions {
  restoreAppState: () => Promise<void>;
  saveAppState: () => Promise<void>;
  clearStateSaveTimer: () => void;
  setAppStateRestoring: (value: boolean) => void;

  onAuthSignedOut: () => void;
  onBeforeLogout: () => void;
  onLogoutSuccess: () => void;
}

export function useAppAuth(
  options: AppAuthOptions
) {
  // ログインユーザー
  const currentUser = ref<LoginUser | null>(null);

  // Firebase認証状態
  const authStateReady = ref(false);
  const authUser = ref<User | null>(null);

  // 再認証モーダル
  const reauthModalOpen = ref(false);

  // 認証状態監視の解除処理
  let unsubscribeAuthState:
    (() => void) | null = null;

  // 再認証要求
  function handleReauthenticationRequired(): void {
    if (
      currentUser.value &&
      auth.currentUser
    ) {
      reauthModalOpen.value = true;
    }
  }

  // 再認証成功
  function handleReauthenticationSuccess(): void {
    reauthModalOpen.value = false;
  }

  // ログイン成功
  async function handleLoginSuccess(
    user: LoginUser
  ): Promise<void> {
    options.setAppStateRestoring(true);

    try {
      currentUser.value = user;

      await options.restoreAppState();
    } finally {
      options.setAppStateRestoring(false);
    }
  }

  // ログアウト
  async function handleLogout(): Promise<void> {
    if (!currentUser.value) return;

    options.onBeforeLogout();

    reauthModalOpen.value = false;

    options.clearStateSaveTimer();

    try {
      // ログアウト履歴を保存
      try {
        await addDoc(
          collection(db, "user_logout_history"),
          {
            user_id: currentUser.value.userId,
            user_name: currentUser.value.userName,
            logout_at: serverTimestamp(),
          }
        );
      } catch (error) {
        console.error(
          "ログアウト履歴保存エラー:",
          error
        );
      }

      // 現在の画面設定を保存
      await options.saveAppState();

      // Firebase Authenticationからログアウト
      await signOut(auth);

      currentUser.value = null;

      options.onLogoutSuccess();
    } catch (error) {
      console.error(
        "ログアウトエラー:",
        error
      );

      window.alert(
        "ログアウトできませんでした。"
      );
    }
  }

  // 認証状態の監視開始
  onMounted(() => {
    window.addEventListener(
      "frontier:reauth-required",
      handleReauthenticationRequired
    );

    unsubscribeAuthState = onAuthStateChanged(
      auth,
      (user) => {
        authUser.value = user;
        authStateReady.value = true;

        if (!user) {
          options.clearStateSaveTimer();

          currentUser.value = null;

          reauthModalOpen.value = false;

          options.onAuthSignedOut();
        }
      }
    );
  });

  // 認証状態の監視終了
  onBeforeUnmount(() => {
    window.removeEventListener(
      "frontier:reauth-required",
      handleReauthenticationRequired
    );

    unsubscribeAuthState?.();

    unsubscribeAuthState = null;
  });

  return {
    currentUser,
    authStateReady,
    authUser,
    reauthModalOpen,

    handleLoginSuccess,
    handleLogout,

    handleReauthenticationRequired,
    handleReauthenticationSuccess,
  };
}
