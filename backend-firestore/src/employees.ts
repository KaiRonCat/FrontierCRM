
import { Router } from "express";
import {
  adminAuth,
  adminDb,
} from "@frontier/firebase-auth";
import type {
  DocumentData,
  DocumentReference,
  Transaction,
} from "firebase-admin/firestore";
import { requireAdmin } from "./admin-auth.js";
import { createTransport } from "nodemailer";

const router = Router();
const db = adminDb;

interface EmployeeInput {
  code: string;
  name: string;
  name_short: string;
  branch: string;
  email: string;
  role: string;
  enabled: boolean;
  is_employee: boolean;
}

function isEmployeeInput(value: unknown): value is EmployeeInput {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const data = value as Record<string, unknown>;

  return (
    typeof data.code === "string" &&
    typeof data.name === "string" &&
    typeof data.name_short === "string" &&
    typeof data.branch === "string" &&
    typeof data.email === "string" &&
    (data.role === "admin" || data.role === "user") &&
    typeof data.enabled === "boolean" &&
    typeof data.is_employee === "boolean"
  );
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function getSmtpTransporter() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_APP_PASSWORD;

  if (!user || !pass) {
    throw new Error("SMTP_USER または SMTP_APP_PASSWORD が設定されていません。");
  }

  const port = Number(process.env.SMTP_PORT || 465);

  return createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
  });
}

async function findAccountByUserId(userId: string) {
  const snapshot = await db
    .collection("user_accounts")
    .where("user_id", "==", userId)
    .get();

  if (snapshot.docs.length > 1) {
    throw new Error("社員に複数のログインアカウントが紐付いています。");
  }

  return snapshot.docs[0] ?? null;
}

async function findAuthUserByEmail(email: string) {
  try {
    return await adminAuth.getUserByEmail(email);
  } catch (error) {
    const authError = error as { code?: string };

    if (authError.code === "auth/user-not-found") {
      return null;
    }

    throw error;
  }
}

// 旧 branch_id から営業所名を取得するための対応表
async function getBranchNameMap(): Promise<Map<string, string>> {
  const snapshot = await db.collection("dealer_master").get();
  const branchMap = new Map<string, string>();

  snapshot.forEach((doc) => {
    const name = doc.data().name;

    if (typeof name === "string") {
      branchMap.set(doc.id, name);
    }
  });

  return branchMap;
}

// 既存社員の branch が未登録の場合だけ旧 branch_id から補完
function getEmployeeBranch(
  employee: DocumentData,
  branchMap: Map<string, string>
): string {
  if (typeof employee.branch === "string") {
    return employee.branch;
  }

  if (typeof employee.branch_id === "string") {
    return branchMap.get(employee.branch_id) ?? "";
  }

  return "";
}

// 社員一覧取得
router.get("/", requireAdmin, async (_req, res) => {
  try {
    const [
      employeeSnapshot,
      accountSnapshot,
      branchMap,
    ] = await Promise.all([
      db.collection("users").get(),
      db.collection("user_accounts").get(),
      getBranchNameMap(),
    ]);

    const accountMap = new Map<
      string,
      {
        email: string;
        role: string;
        passwordSet: boolean;
        passwordSetAt: unknown;
        initialEmailSentAt: unknown;
        initialEmailSendCount: number;
      }
    >();

    for (const accountDoc of accountSnapshot.docs) {
      const account = accountDoc.data();

      if (typeof account.user_id !== "string") {
        continue;
      }

      const passwordSet = Boolean(account.password_set_at);

      accountMap.set(account.user_id, {
        email: typeof account.email === "string" ? account.email : "",
        role: typeof account.role === "string" ? account.role : "",
        passwordSet,
        passwordSetAt: account.password_set_at ?? null,
        initialEmailSentAt: account.initial_email_sent_at ?? null,
        initialEmailSendCount:
          typeof account.initial_email_send_count === "number"
            ? account.initial_email_send_count
            : 0,
      });
    }

    const employees = employeeSnapshot.docs.map((doc) => {
      const data = doc.data();
      const account = accountMap.get(doc.id);

      return {
        userId: doc.id,
        ...data,
        branch: getEmployeeBranch(data, branchMap),
        email: account?.email ?? "",
        role: account?.role ?? "",
        password_set: account?.passwordSet ?? false,
        password_set_at: account?.passwordSetAt ?? null,
        initial_email_sent_at: account?.initialEmailSentAt ?? null,
        initial_email_send_count:
          account?.initialEmailSendCount ?? 0,
      };
    });

    res.json({
      status: "ok",
      employees,
    });
  } catch (error) {
    console.error("Employee list error:", error);

    res.status(500).json({
      error: "Failed to retrieve employee list.",
    });
  }
});

// 社員新規登録
router.post("/", requireAdmin, async (req, res) => {
  let employeeRef: DocumentReference | null = null;
  let createdAuthUid: string | null = null;

  try {
    if (!isEmployeeInput(req.body)) {
      res.status(400).json({
        error: "Invalid employee data.",
      });
      return;
    }

    const currentUserId = res.locals.uid as string;
    const form = req.body;
    const email = normalizeEmail(form.email);

    if (!isEmail(email)) {
      res.status(400).json({
        error: "有効なメールアドレスを入力してください。",
      });
      return;
    }

    const existingAuthUser = await findAuthUserByEmail(email);

    employeeRef = db.collection("users").doc();

    let authUser = existingAuthUser;

    if (authUser) {
      const existingAccount = await db
        .collection("user_accounts")
        .doc(authUser.uid)
        .get();

      if (existingAccount.exists) {
        res.status(409).json({
          error: "このFirebaseアカウントは既に別の社員に紐付いています。",
        });
        return;
      }
    } else {
      authUser = await adminAuth.createUser({
        email,
        displayName: form.name.trim(),
      });

      createdAuthUid = authUser.uid;
    }

    await employeeRef.set({
      code: form.code.trim(),
      name: form.name.trim(),
      name_short: form.name_short.trim(),
      branch: form.branch.trim(),
      enabled: form.enabled,
      is_employee: form.is_employee,
      deleted: false,
      created_at: new Date(),
      created_by: currentUserId,
      updated_at: new Date(),
      updated_by: currentUserId,
    });

    await db.collection("user_accounts").doc(authUser.uid).set({
      user_id: employeeRef.id,
      email,
      role: form.role,
      initial_email_sent_at: null,
      initial_email_sent_by: null,
      initial_email_send_count: 0,
      password_set_at: authUser.passwordHash ? new Date() : null,
      first_login_at: null,
      created_at: new Date(),
    });

    res.status(201).json({
      status: "ok",
      userId: employeeRef.id,
    });
  } catch (error) {
    console.error("Employee creation error:", error);

    if (employeeRef) {
      try {
        await employeeRef.delete();
      } catch (rollbackError) {
        console.error("Employee rollback error:", rollbackError);
      }
    }

    if (createdAuthUid) {
      try {
        await adminAuth.deleteUser(createdAuthUid);
      } catch (rollbackError) {
        console.error("Firebase Auth rollback error:", rollbackError);
      }
    }

    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : "Failed to create employee.",
    });
  }
});

// 初回パスワード設定案内メール送信
router.post(
  "/:userId/send-initial-email",
  requireAdmin,
  async (req, res) => {
    try {
      const userId = String(req.params.userId);
      const senderUid = res.locals.uid as string;

      const employeeRef = db.collection("users").doc(userId);
      const employeeDoc = await employeeRef.get();

      if (!employeeDoc.exists || employeeDoc.data()?.deleted === true) {
        res.status(404).json({
          error: "Employee not found.",
        });
        return;
      }

      const accountDoc = await findAccountByUserId(userId);

      if (!accountDoc) {
        res.status(404).json({
          error: "ログインアカウントが登録されていません。",
        });
        return;
      }

      const account = accountDoc.data()!;
      const authUser = await adminAuth.getUser(accountDoc.id);

      if (authUser.passwordHash) {
        res.status(409).json({
          error: "この社員は既にパスワードを設定しています。",
        });
        return;
      }

      const email = normalizeEmail(
        typeof account.email === "string" ? account.email : ""
      );

      if (!isEmail(email)) {
        res.status(400).json({
          error: "有効なメールアドレスが登録されていません。",
        });
        return;
      }

      const resetLink = await adminAuth.generatePasswordResetLink(email);

      const transporter = getSmtpTransporter();
      const employee = employeeDoc.data()!;
      const employeeName =
        typeof employee.name === "string" ? employee.name : "社員";

      const from =
        process.env.SMTP_FROM || process.env.SMTP_USER;

      await transporter.sendMail({
        from,
        to: email,
        subject: "Frontier CRM 初回パスワード設定のご案内",
        text: [
          `${employeeName} 様`,
          "",
          "Frontier CRMの初回パスワード設定をご案内します。",
          "以下のリンクからパスワードを設定してください。",
          "",
          resetLink,
          "",
          "このメールに心当たりがない場合は、破棄してください。",
        ].join("\n"),
      });

      const senderAccount = await db
        .collection("user_accounts")
        .doc(senderUid)
        .get();

      const senderUserId = senderAccount.exists
        ? senderAccount.data()?.user_id ?? senderUid
        : senderUid;

      await accountDoc.ref.update({
        initial_email_sent_at: new Date(),
        initial_email_sent_by: senderUserId,
        initial_email_send_count:
          (account.initial_email_send_count ?? 0) + 1,
      });

      res.json({
        status: "ok",
        message: "初回パスワード設定案内メールを送信しました。",
      });
    } catch (error) {
      console.error("Initial password email error:", error);

      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : "初回案内メールの送信に失敗しました。",
      });
    }
  }
);

// 社員情報更新
router.put("/:userId", requireAdmin, async (req, res) => {
  let createdAuthUid: string | null = null;

  try {
    if (!isEmployeeInput(req.body)) {
      res.status(400).json({
        error: "Invalid employee data.",
      });
      return;
    }

    const userId = String(req.params.userId);
    const currentUserId = res.locals.uid as string;
    const form = req.body;
    const email = normalizeEmail(form.email);

    const employeeRef = db.collection("users").doc(userId);
    const employeeDoc = await employeeRef.get();

    if (!employeeDoc.exists || employeeDoc.data()?.deleted === true) {
      res.status(404).json({
        error: "Employee not found.",
      });
      return;
    }

    const accountDoc = await findAccountByUserId(userId);

    // ログインアカウントがない旧社員
    if (!accountDoc) {
      // 退職社員には新しいログインアカウントを作成しない
      if (!form.enabled) {
        if (email !== "") {
          res.status(400).json({
            error: "退職社員にはログイン用メールアドレスを設定できません。",
          });
          return;
        }

        await employeeRef.update({
          code: form.code.trim(),
          name: form.name.trim(),
          name_short: form.name_short.trim(),
          branch: form.branch.trim(),
          enabled: form.enabled,
          is_employee: form.is_employee,
          updated_at: new Date(),
          updated_by: currentUserId,
        });

        res.json({
          status: "ok",
          userId,
        });
        return;
      }

      // 在籍社員でメールアドレスが空欄なら社員情報だけ更新
      if (email === "") {
        await employeeRef.update({
          code: form.code.trim(),
          name: form.name.trim(),
          name_short: form.name_short.trim(),
          branch: form.branch.trim(),
          enabled: form.enabled,
          is_employee: form.is_employee,
          updated_at: new Date(),
          updated_by: currentUserId,
        });

        res.json({
          status: "ok",
          userId,
        });
        return;
      }

      if (!isEmail(email)) {
        res.status(400).json({
          error: "有効なメールアドレスを入力してください。",
        });
        return;
      }

      // メールアドレスに該当するFirebaseアカウントを確認
      let authUser = await findAuthUserByEmail(email);

      if (authUser) {
        const existingAccount = await db
          .collection("user_accounts")
          .doc(authUser.uid)
          .get();

        if (existingAccount.exists) {
          res.status(409).json({
            error: "このメールアドレスのFirebaseアカウントは既に連携されています。",
          });
          return;
        }
      } else {
        authUser = await adminAuth.createUser({
          email,
          displayName: form.name.trim(),
        });

        createdAuthUid = authUser.uid;
      }

      const uid = authUser.uid;
      const previousDisabled = authUser.disabled;

      try {
        if (previousDisabled) {
          await adminAuth.updateUser(uid, {
            disabled: false,
          });
        }

        const newAccountRef = db.collection("user_accounts").doc(uid);

        await db.runTransaction(async (transaction: Transaction) => {
          const existingAccount = await transaction.get(newAccountRef);

          if (existingAccount.exists) {
            throw new Error("このFirebaseアカウントは既に連携されています。");
          }

          transaction.update(employeeRef, {
            code: form.code.trim(),
            name: form.name.trim(),
            name_short: form.name_short.trim(),
            branch: form.branch.trim(),
            enabled: form.enabled,
            is_employee: form.is_employee,
            updated_at: new Date(),
            updated_by: currentUserId,
          });

          transaction.set(newAccountRef, {
            user_id: userId,
            email,
            role: form.role,
            initial_email_sent_at: null,
            initial_email_sent_by: null,
            initial_email_send_count: 0,
            password_set_at: authUser.passwordHash
              ? new Date()
              : null,
            first_login_at: null,
            created_at: new Date(),
          });
        });

        createdAuthUid = null;
      } catch (error) {
        if (!createdAuthUid && previousDisabled) {
          try {
            await adminAuth.updateUser(uid, {
              disabled: previousDisabled,
            });
          } catch (rollbackError) {
            console.error(
              "Firebase Auth status rollback error:",
              rollbackError
            );
          }
        }

        throw error;
      }

      res.json({
        status: "ok",
        userId,
      });
      return;
    }

    // 既にログインアカウントがある社員
    if (!isEmail(email)) {
      res.status(400).json({
        error: "有効なメールアドレスを入力してください。",
      });
      return;
    }

    const account = accountDoc.data()!;
    const uid = accountDoc.id;
    const oldEmail = account.email as string;

    const existingAuthUser = await findAuthUserByEmail(email);

    if (existingAuthUser && existingAuthUser.uid !== uid) {
      res.status(409).json({
        error: "変更先のメールアドレスは既に使用されています。",
      });
      return;
    }

    const authUser = await adminAuth.getUser(uid);
    const previousDisabled = authUser.disabled;
    const nextDisabled = !form.enabled;

    let authStateChanged = false;
    let authEmailChanged = false;

    try {
      if (normalizeEmail(oldEmail) !== email) {
        await adminAuth.updateUser(uid, { email });
        authEmailChanged = true;
      }

      if (previousDisabled !== nextDisabled) {
        await adminAuth.updateUser(uid, {
          disabled: nextDisabled,
        });
        authStateChanged = true;
      }

      if (!form.enabled) {
        await adminAuth.revokeRefreshTokens(uid);
      }

      await db.runTransaction(async (transaction: Transaction) => {
        transaction.update(employeeRef, {
          code: form.code.trim(),
          name: form.name.trim(),
          name_short: form.name_short.trim(),
          branch: form.branch.trim(),
          enabled: form.enabled,
          is_employee: form.is_employee,
          updated_at: new Date(),
          updated_by: currentUserId,
        });

        transaction.update(accountDoc.ref, {
          email,
          role: form.role,
        });
      });
    } catch (error) {
      if (authStateChanged) {
        try {
          await adminAuth.updateUser(uid, {
            disabled: previousDisabled,
          });
        } catch (rollbackError) {
          console.error(
            "Firebase Auth status rollback error:",
            rollbackError
          );
        }
      }

      if (authEmailChanged) {
        try {
          await adminAuth.updateUser(uid, {
            email: oldEmail,
          });
        } catch (rollbackError) {
          console.error(
            "Firebase Auth email rollback error:",
            rollbackError
          );
        }
      }

      throw error;
    }

    res.json({
      status: "ok",
      userId,
    });
  } catch (error) {
    if (createdAuthUid) {
      try {
        await adminAuth.deleteUser(createdAuthUid);
      } catch (deleteError) {
        console.error(
          "Firebase Auth cleanup error:",
          deleteError
        );
      }
    }

    console.error("Employee update error:", error);

    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : "Failed to update employee.",
    });
  }
});

// 社員論理削除
router.delete("/:userId", requireAdmin, async (req, res) => {
  try {
    const userId = String(req.params.userId);
    const currentUserId = res.locals.uid as string;

    const employeeRef = db.collection("users").doc(userId);
    const employeeDoc = await employeeRef.get();

    if (!employeeDoc.exists) {
      res.status(404).json({
        error: "Employee not found.",
      });
      return;
    }

    const data = employeeDoc.data()!;

    if (data.deleted === true) {
      res.status(409).json({
        error: "Employee has already been deleted.",
      });
      return;
    }

    const accountDoc = await findAccountByUserId(userId);
    const account = accountDoc?.data();

    const branchMap = await getBranchNameMap();

    const employeeSnapshot = {
      code: data.code ?? "",
      name: data.name ?? "",
      name_short: data.name_short ?? "",
      branch: getEmployeeBranch(data, branchMap),
      email: account?.email ?? "",
      role: account?.role ?? "",
      enabled: data.enabled ?? true,
      is_employee: data.is_employee ?? false,
      deleted: data.deleted ?? false,
    };

    await employeeRef.update({
      deleted: true,
      deleted_at: new Date(),
      deleted_by: currentUserId,
      deleted_data: employeeSnapshot,
      updated_at: new Date(),
      updated_by: currentUserId,
    });

    res.json({
      status: "ok",
      userId,
    });
  } catch (error) {
    console.error("Employee deletion error:", error);

    res.status(500).json({
      error: "Failed to delete employee.",
    });
  }
});

// 社員詳細取得
router.get("/:userId", requireAdmin, async (req, res) => {
  try {
    const userId = String(req.params.userId);

    const userDoc = await db
      .collection("users")
      .doc(userId)
      .get();

    if (!userDoc.exists) {
      res.status(404).json({
        error: "Employee not found.",
      });
      return;
    }

    const accountDoc = await findAccountByUserId(userId);
    const account = accountDoc?.data();
    const userData = userDoc.data()!;
    const branchMap = await getBranchNameMap();

    res.json({
      status: "ok",
      employee: {
        userId: userDoc.id,
        ...userData,
        branch: getEmployeeBranch(userData, branchMap),
        email: account?.email ?? "",
        role: account?.role ?? "",
        password_set: account?.password_set_at != null,
      },
    });
  } catch (error) {
    console.error("Employee detail error:", error);

    res.status(500).json({
      error: "Failed to retrieve employee details.",
    });
  }
});

export default router;
