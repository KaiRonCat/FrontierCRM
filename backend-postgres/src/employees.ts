import { Router } from "express";
import type { Request, Response } from "express";
import { adminAuth } from "@frontier/firebase-auth";
import { pool } from "./postgres-conn.js";
import { requireAdmin } from "./admin-auth.js";
import { createTransport } from "nodemailer";

const router = Router();

interface EmployeeInput {
  code: string;
  name: string;
  name_short: string;
  branch: string;
  email: string;
  role: "admin" | "user";
  enabled: boolean;
  is_employee: boolean;
}

function validateEmployeeInput(body: unknown): EmployeeInput | null {
  if (!body || typeof body !== "object") return null;

  const data = body as Record<string, unknown>;

  if (
    typeof data.code !== "string" ||
    typeof data.name !== "string" ||
    typeof data.name_short !== "string" ||
    typeof data.branch !== "string" ||
    typeof data.email !== "string" ||
    (data.role !== "admin" && data.role !== "user") ||
    typeof data.enabled !== "boolean" ||
    typeof data.is_employee !== "boolean"
  ) {
    return null;
  }

  return {
    code: data.code.trim(),
    name: data.name.trim(),
    name_short: data.name_short.trim(),
    branch: data.branch.trim(),
    email: data.email.trim(),
    role: data.role,
    enabled: data.enabled,
    is_employee: data.is_employee,
  };
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function getTransporter() {
  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_APP_PASSWORD;

  if (!user || !password) {
    throw new Error("SMTP settings are missing.");
  }

  return createTransport({
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT ?? 465),
    secure: Number(process.env.SMTP_PORT ?? 465) === 465,
    auth: {
      user,
      pass: password,
    },
  });
}

function getInitialEmailSender(): string {
  return process.env.SMTP_FROM ?? process.env.SMTP_USER ?? "";
}

async function findAccountByUserId(userId: string) {
  const result = await pool.query(
    `
    SELECT *
    FROM employee.user_accounts
    WHERE user_id = $1
    `,
    [userId]
  );

  if (result.rows.length > 1) {
    throw new Error("Multiple accounts are linked to this employee.");
  }

  return result.rows[0] ?? null;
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

function getUserId(res: Response): string {
  const userId = res.locals.userId;

  if (userId === undefined || userId === null) {
    throw new Error("Authenticated user ID is missing.");
  }

  return String(userId);
}

function isDeleted(employee: { deleted_at: Date | null }): boolean {
  return employee.deleted_at !== null;
}

// 社員一覧
router.get("/", requireAdmin, async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `
      SELECT
        u.id AS "userId",
        u.code,
        u.name,
        u.name_short,
        u.branch,
        u.enabled,
        u.is_employee,
        ua.email,
        ua.role,
        ua.password_set_at,
        ua.initial_email_sent_at,
        COALESCE(ua.initial_email_send_count, 0)
          AS initial_email_send_count
      FROM employee.users AS u
      LEFT JOIN employee.user_accounts AS ua
        ON ua.user_id = u.id
      WHERE u.deleted_at IS NULL
      ORDER BY u.id
      `
    );

    res.json({
      employees: result.rows.map((row) => ({
        ...row,
        password_set: row.password_set_at !== null,
      })),
    });
  } catch (error) {
    console.error("Employee list error:", error);
    res.status(500).json({
      error: "Failed to retrieve employees.",
    });
  }
});

// 社員登録
router.post("/", requireAdmin, async (req: Request, res: Response) => {
  const input = validateEmployeeInput(req.body);

  if (!input) {
    res.status(400).json({
      error: "Invalid employee data.",
    });
    return;
  }

  const email = normalizeEmail(input.email);

  if (!email || !isEmail(email)) {
    res.status(400).json({
      error: "A valid email address is required.",
    });
    return;
  }

  let authUserCreated = false;
  let authUid: string | null = null;
  const client = await pool.connect();

  try {
    const existingAuthUser = await findAuthUserByEmail(email);

    let authUser = existingAuthUser;

    if (authUser) {
      const linkedAccount = await pool.query(
        `
        SELECT firebase_uid
        FROM employee.user_accounts
        WHERE firebase_uid = $1
        `,
        [authUser.uid]
      );

      if (linkedAccount.rowCount) {
        res.status(409).json({
          error: "This Firebase account is already linked.",
        });
        return;
      }
    } else {
      authUser = await adminAuth.createUser({
        email,
        displayName: input.name,
        disabled: !input.enabled,
      });
      authUserCreated = true;
    }

    authUid = authUser.uid;

    await client.query("BEGIN");

    const employeeResult = await client.query(
      `
      INSERT INTO employee.users (
        code,
        name,
        name_short,
        branch,
        enabled,
        is_employee,
        must_change_pwd,
        created_at,
        created_by,
        updated_at,
        updated_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, TRUE, NOW(), $7, NOW(), $7)
      RETURNING id
      `,
      [
        input.code,
        input.name,
        input.name_short,
        input.branch,
        input.enabled,
        input.is_employee,
        getUserId(res),
      ]
    );

    const userId = employeeResult.rows[0].id;

    await client.query(
      `
      INSERT INTO employee.user_accounts (
        firebase_uid,
        user_id,
        email,
        role,
        initial_email_sent_at,
        initial_email_sent_by,
        initial_email_send_count,
        password_set_at,
        first_login_at,
        created_at
      )
      VALUES ($1, $2, $3, $4, NULL, NULL, 0, $5, NULL, NOW())
      `,
      [
        authUid,
        userId,
        email,
        input.role,
        authUser.passwordHash ? new Date() : null,
      ]
    );

    await client.query("COMMIT");

    res.status(201).json({
      userId: String(userId),
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);

    if (authUserCreated && authUid) {
      await adminAuth.deleteUser(authUid).catch((rollbackError) => {
        console.error("Firebase Auth rollback error:", rollbackError);
      });
    }

    console.error("Employee creation error:", error);
    res.status(500).json({
      error: "Failed to create employee.",
    });
  } finally {
    client.release();
  }
});

// 初回案内メール送信
router.post(
  "/:userId/send-initial-email",
  requireAdmin,
  async (req: Request, res: Response) => {
    const userId = String(req.params.userId);

    try {
      const employeeResult = await pool.query(
        `
        SELECT id, name, deleted_at
        FROM employee.users
        WHERE id = $1
        `,
        [userId]
      );

      const employee = employeeResult.rows[0];

      if (!employee || isDeleted(employee)) {
        res.status(404).json({
          error: "Employee not found.",
        });
        return;
      }

      const account = await findAccountByUserId(userId);

      if (!account) {
        res.status(404).json({
          error: "Linked account not found.",
        });
        return;
      }

      const authUser = await adminAuth.getUser(account.firebase_uid);

      if (authUser.passwordHash) {
        res.status(400).json({
          error: "The account password has already been set.",
        });
        return;
      }

      const email = normalizeEmail(account.email ?? "");

      if (!email || !isEmail(email)) {
        res.status(400).json({
          error: "A valid email address is required.",
        });
        return;
      }

      const link = await adminAuth.generatePasswordResetLink(email);
      const transporter = getTransporter();

      await transporter.sendMail({
        from: getInitialEmailSender(),
        to: email,
        subject: "Frontier CRM 初回ログインのご案内",
        text: [
          `${employee.name} 様`,
          "",
          "以下のURLからパスワードを設定してください。",
          link,
          "",
          "このメールに心当たりがない場合は、管理者にお問い合わせください。",
        ].join("\n"),
      });

      await pool.query(
        `
        UPDATE employee.user_accounts
        SET
          initial_email_sent_at = NOW(),
          initial_email_sent_by = $1,
          initial_email_send_count =
            COALESCE(initial_email_send_count, 0) + 1
        WHERE firebase_uid = $2
        `,
        [getUserId(res), account.firebase_uid]
      );

      res.json({
        message: "初回案内メールを送信しました。",
      });
    } catch (error) {
      console.error("Initial email error:", error);
      res.status(500).json({
        error: "Failed to send initial email.",
      });
    }
  }
);

// 社員情報更新
router.put("/:userId", requireAdmin, async (req: Request, res: Response) => {
  const userId = String(req.params.userId);
  const input = validateEmployeeInput(req.body);

  if (!input) {
    res.status(400).json({
      error: "Invalid employee data.",
    });
    return;
  }

  const email = normalizeEmail(input.email);

  const client = await pool.connect();

  let authUid: string | null = null;
  let previousAuthEmail: string | undefined;
  let previousAuthDisabled: boolean | undefined;
  let authChanged = false;
  let authCreated = false;

  try {
    const employeeResult = await client.query(
      `
      SELECT *
      FROM employee.users
      WHERE id = $1
      `,
      [userId]
    );

    const employee = employeeResult.rows[0];

    if (!employee || employee.deleted_at !== null) {
      res.status(404).json({
        error: "Employee not found.",
      });
      return;
    }

    const account = await findAccountByUserId(userId);

    if (!account) {
      if (!input.enabled && email) {
        res.status(400).json({
          error: "Email must be blank when disabling an employee without an account.",
        });
        return;
      }

      if (!email) {
        await pool.query(
          `
          UPDATE employee.users
          SET
            code = $1,
            name = $2,
            name_short = $3,
            branch = $4,
            enabled = $5,
            is_employee = $6,
            updated_at = NOW(),
            updated_by = $7
          WHERE id = $8
          `,
          [
            input.code,
            input.name,
            input.name_short,
            input.branch,
            input.enabled,
            input.is_employee,
            getUserId(res),
            userId,
          ]
        );

        res.json({ userId: String(userId) });
        return;
      }

      if (!isEmail(email)) {
        res.status(400).json({
          error: "A valid email address is required.",
        });
        return;
      }

      let authUser = await findAuthUserByEmail(email);

      if (authUser) {
        const linkedAccount = await pool.query(
          `
          SELECT firebase_uid
          FROM employee.user_accounts
          WHERE firebase_uid = $1
          `,
          [authUser.uid]
        );

        if (linkedAccount.rowCount) {
          res.status(409).json({
            error: "This Firebase account is already linked.",
          });
          return;
        }

        previousAuthEmail = authUser.email;
        previousAuthDisabled = authUser.disabled;

        if (authUser.disabled !== !input.enabled) {
          authUser = await adminAuth.updateUser(authUser.uid, {
            disabled: !input.enabled,
          });
          authChanged = true;
        }
      } else {
        authUser = await adminAuth.createUser({
          email,
          displayName: input.name,
          disabled: !input.enabled,
        });
        authCreated = true;
      }

      authUid = authUser.uid;

      await client.query("BEGIN");

      await client.query(
        `
        UPDATE employee.users
        SET
          code = $1,
          name = $2,
          name_short = $3,
          branch = $4,
          enabled = $5,
          is_employee = $6,
          updated_at = NOW(),
          updated_by = $7
        WHERE id = $8
        `,
        [
          input.code,
          input.name,
          input.name_short,
          input.branch,
          input.enabled,
          input.is_employee,
          getUserId(res),
          userId,
        ]
      );

      await client.query(
        `
        INSERT INTO employee.user_accounts (
          firebase_uid,
          user_id,
          email,
          role,
          created_at
        )
        VALUES ($1, $2, $3, $4, NOW())
        `,
        [authUid, userId, email, input.role]
      );

      await client.query("COMMIT");

      res.json({ userId: String(userId) });
      return;
    }

    if (!email || !isEmail(email)) {
      res.status(400).json({
        error: "A valid email address is required.",
      });
      return;
    }

    const authUser = await adminAuth.getUser(account.firebase_uid);

    const emailOwner = await findAuthUserByEmail(email);

    if (emailOwner && emailOwner.uid !== authUser.uid) {
      res.status(409).json({
        error: "This email address is already in use.",
      });
      return;
    }

    previousAuthEmail = authUser.email;
    previousAuthDisabled = authUser.disabled;
    authUid = authUser.uid;

    if (
      authUser.email !== email ||
      authUser.disabled !== !input.enabled
    ) {
      await adminAuth.updateUser(authUser.uid, {
        email,
        displayName: input.name,
        disabled: !input.enabled,
      });
      authChanged = true;
    }

    if (!input.enabled) {
      await adminAuth.revokeRefreshTokens(authUser.uid);
    }

    await client.query("BEGIN");

    await client.query(
      `
      UPDATE employee.users
      SET
        code = $1,
        name = $2,
        name_short = $3,
        branch = $4,
        enabled = $5,
        is_employee = $6,
        updated_at = NOW(),
        updated_by = $7
      WHERE id = $8
      `,
      [
        input.code,
        input.name,
        input.name_short,
        input.branch,
        input.enabled,
        input.is_employee,
        getUserId(res),
        userId,
      ]
    );

    await client.query(
      `
      UPDATE employee.user_accounts
      SET
        email = $1,
        role = $2
      WHERE firebase_uid = $3
      `,
      [email, input.role, account.firebase_uid]
    );

    await client.query("COMMIT");

    res.json({ userId: String(userId) });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);

    if (authUid && authCreated) {
      await adminAuth.deleteUser(authUid).catch((rollbackError) => {
        console.error("Firebase Auth rollback error:", rollbackError);
      });
    } else if (authUid && authChanged) {
      await adminAuth.updateUser(authUid, {
        ...(previousAuthEmail ? { email: previousAuthEmail } : {}),
        ...(previousAuthDisabled !== undefined
          ? { disabled: previousAuthDisabled }
          : {}),
      }).catch((rollbackError) => {
        console.error("Firebase Auth rollback error:", rollbackError);
      });
    }

    console.error("Employee update error:", error);
    res.status(500).json({
      error: "Failed to update employee.",
    });
  } finally {
    client.release();
  }
});

// 社員論理削除
router.delete("/:userId", requireAdmin, async (req: Request, res: Response) => {
  const userId = String(req.params.userId);

  try {
    const employeeResult = await pool.query(
      `
      SELECT id, deleted_at
      FROM employee.users
      WHERE id = $1
      `,
      [userId]
    );

    const employee = employeeResult.rows[0];

    if (!employee || employee.deleted_at !== null) {
      res.status(404).json({
        error: "Employee not found.",
      });
      return;
    }

    await pool.query(
      `
      UPDATE employee.users
      SET
        deleted_at = NOW(),
        deleted_by = $1,
        updated_at = NOW(),
        updated_by = $1
      WHERE id = $2
      `,
      [getUserId(res), userId]
    );

    res.json({
      userId: String(userId),
    });
  } catch (error) {
    console.error("Employee deletion error:", error);
    res.status(500).json({
      error: "Failed to delete employee.",
    });
  }
});

// 社員詳細
router.get("/:userId", requireAdmin, async (req: Request, res: Response) => {
  const userId = String(req.params.userId);

  try {
    const result = await pool.query(
      `
      SELECT
        u.id AS "userId",
        u.code,
        u.name,
        u.name_short,
        u.branch,
        u.enabled,
        u.is_employee,
        u.deleted_at,
        ua.email,
        ua.role,
        ua.password_set_at,
        ua.initial_email_sent_at,
        COALESCE(ua.initial_email_send_count, 0)
          AS initial_email_send_count
      FROM employee.users AS u
      LEFT JOIN employee.user_accounts AS ua
        ON ua.user_id = u.id
      WHERE u.id = $1
        AND u.deleted_at IS NULL
      `,
      [userId]
    );

    if (result.rowCount === 0) {
      res.status(404).json({
        error: "Employee not found.",
      });
      return;
    }

    const row = result.rows[0];

    res.json({
      ...row,
      password_set: row.password_set_at !== null,
    });
  } catch (error) {
    console.error("Employee detail error:", error);
    res.status(500).json({
      error: "Failed to retrieve employee.",
    });
  }
});

export default router;
