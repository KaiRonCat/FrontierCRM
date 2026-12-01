import "./login.css";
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
  getDocs,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";

export function renderLogin(app: HTMLDivElement): void {
  app.innerHTML = `
    <main class="login-container">
      <div class="company-brand">
        <img
          class="company-logo"
          src="/images/favicon.png"
          alt="会社ロゴ"
        >
        <span class="company-name">フロンティア株式会社</span>
      </div>

      <!-- <h1>Frontier CRM</h1> -->

      <section id="login-area">
        <!-- <h2>ログイン</h2> -->

        <form id="login-form">
          <div>
            <label for="email">メールアドレス</label>
            <input
              id="email"
              type="email"
              autocomplete="username"
              required
            />
          </div>

          <div>
            <label for="password">パスワード</label>
            <input
              id="password"
              type="password"
              autocomplete="current-password"
              required
            />
          </div>

          <button id="login-button" type="submit">ログイン</button>
        </form>

        <button
          id="reset-password-button"
          type="button"
          class="text-button"
        >
          パスワードを忘れたときはこちら
        </button>
      </section>

      <section id="account-area" hidden>
        <h2>ログイン完了</h2>
        <p>ログイン中です。</p>
        <p>メールアドレス：<span id="user-email"></span></p>
        <button id="logout-button" type="button">ログアウト</button>
      </section>

      <p id="message" role="status"></p>
    </main>
  `;

  const loginArea = app.querySelector<HTMLElement>("#login-area")!;
  const loginForm = app.querySelector<HTMLFormElement>("#login-form")!;
  const emailInput = app.querySelector<HTMLInputElement>("#email")!;
  const passwordInput = app.querySelector<HTMLInputElement>("#password")!;
  const loginButton = app.querySelector<HTMLButtonElement>("#login-button")!;

  const resetPasswordButton =
    app.querySelector<HTMLButtonElement>("#reset-password-button")!;

  const accountArea = app.querySelector<HTMLElement>("#account-area")!;
  const userEmail = app.querySelector<HTMLSpanElement>("#user-email")!;
  const logoutButton = app.querySelector<HTMLButtonElement>("#logout-button")!;
  const message = app.querySelector<HTMLParagraphElement>("#message")!;

  // ログイン操作による認証かどうかを判定する
  let loginRequested = false;

  // ログイン中の社員情報
  let currentUserDocId: string | null = null;
  let currentUserName: string | null = null;

  // ログイン処理
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    message.textContent = "ログインしています...";
    loginButton.disabled = true;
    loginRequested = true;

    try {
      await signInWithEmailAndPassword(
        auth,
        emailInput.value.trim(),
        passwordInput.value
      );

      passwordInput.value = "";

    } catch (error) {
      console.error("ログインエラー:", error);

      loginRequested = false;

      message.textContent =
        "ログインできませんでした。\nメールアドレスとパスワードを確認してください。";

    } finally {
      loginButton.disabled = false;
    }
  });

  // パスワード再設定メール送信
  resetPasswordButton.addEventListener("click", async () => {
    const email = emailInput.value.trim();

    if (!email) {
      message.textContent =
        "先にメールアドレスを入力してください。";
      emailInput.focus();
      return;
    }

    if (!emailInput.checkValidity()) {
      message.textContent =
        "メールアドレスの形式を確認してください。";
      emailInput.focus();
      return;
    }

    message.textContent = "送信しています...";
    resetPasswordButton.disabled = true;

    try {
      await sendPasswordResetEmail(auth, email);

    } catch (error) {
      console.error("パスワード再設定メール送信エラー:", error);
    }

    message.textContent =
      "該当するアカウントがある場合、パスワード再設定メールを送信しました。メールをご確認ください。";

    resetPasswordButton.disabled = false;
  });

  // ログアウト処理
  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;

    let logoutHistorySaved = true;

    try {
      if (currentUserDocId && currentUserName) {
        await addDoc(collection(db, "user_logout_history"), {
          user_id: currentUserDocId,
          user_name: currentUserName,
          logout_at: serverTimestamp(),
        });
      }

    } catch (error) {
      console.error("ログアウト履歴保存エラー:", error);
      logoutHistorySaved = false;
    }

    try {
      await signOut(auth);

      message.textContent = logoutHistorySaved
        ? "ログアウトしました。"
        : "ログアウトしましたが、ログアウト履歴を保存できませんでした。";

    } catch (error) {
      console.error("ログアウトエラー:", error);
      message.textContent = "ログアウトできませんでした。";

    } finally {
      logoutButton.disabled = false;
    }
  });

  // ログイン状態と社員情報の確認
  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      currentUserDocId = null;
      currentUserName = null;
      loginArea.hidden = false;
      accountArea.hidden = true;
      userEmail.textContent = "";
      return;
    }

    // 実際のログイン操作による認証かを取得する
    const shouldRecordLogin = loginRequested;
    loginRequested = false;

    message.textContent = "社員情報を確認しています...";

    try {
      const usersQuery = query(
        collection(db, "users"),
        where("firebase_uid", "==", user.uid)
      );

      const snapshot = await getDocs(usersQuery);

      if (snapshot.empty) {
        await signOut(auth);

        message.textContent =
          "社員情報が登録されていません。\n管理者にお問い合わせください。";
        return;
      }

      const employeeDoc = snapshot.docs[0];
      const employee = employeeDoc.data();

      if (employee.enabled !== true) {
        await signOut(auth);

        message.textContent =
          "このアカウントは利用できません。\n管理者にお問い合わせください。";
        return;
      }

      if (typeof employee.name !== "string" || !employee.name.trim()) {
        await signOut(auth);

        message.textContent =
          "社員名が登録されていません。\n管理者にお問い合わせください。";
        return;
      }

      // 社員情報を保持
      currentUserDocId = employeeDoc.id;
      currentUserName = employee.name;

      // 実際のログイン操作の場合だけ履歴を追加
      if (shouldRecordLogin) {
        await addDoc(collection(db, "user_login_history"), {
          user_id: currentUserDocId,
          user_name: currentUserName,
          login_at: serverTimestamp(),
        });
      }

      loginArea.hidden = true;
      accountArea.hidden = false;
      userEmail.textContent = user.email ?? "";
      message.textContent = "";

    } catch (error) {
      console.error("社員情報確認・ログイン履歴保存エラー:", error);

      currentUserDocId = null;
      currentUserName = null;
      await signOut(auth);

      message.textContent =
        "ログイン情報を確認・保存できませんでした。\n管理者にお問い合わせください。";
    }
  });
}
