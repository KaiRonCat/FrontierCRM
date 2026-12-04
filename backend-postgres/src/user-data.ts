
import { Router, type Request, type Response } from "express";
import { pool } from "./postgres-conn.js";
import { requireAuth } from "./admin-auth.js";

const router = Router();

type UserSettingsInput = {
  layout_json: unknown;
  last_filters: unknown;
  last_tabs: unknown;
};

// ログイン中の社員情報取得
router.get("/auth/me", requireAuth, async (_req: Request, res: Response) => {
  try {
    const uid = res.locals.uid;

    const result = await pool.query(
      `
      SELECT
        u.id AS "userId",
        u.name AS "userName",
        u.name_short AS "nameShort",
        u.branch AS "branch",
        ua.email AS "email",
        ua.role AS "role",
        u.must_change_pwd AS "mustChangePwd",
        ua.first_login_at AS "firstLoginAt"
      FROM employee.user_accounts ua
      INNER JOIN employee.users u
        ON u.id = ua.user_id
      WHERE ua.firebase_uid = $1
        AND u.enabled = TRUE
        AND u.deleted_at IS NULL
      LIMIT 1
      `,
      [uid]
    );

    if (result.rows.length === 0) {
      res.status(403).json({
        error: "利用可能な社員情報がありません。",
      });
      return;
    }

    const employee = result.rows[0];

    if (!employee.firstLoginAt) {
      await pool.query(
        `
        UPDATE employee.user_accounts
        SET first_login_at = NOW()
        WHERE firebase_uid = $1
          AND first_login_at IS NULL
        `,
        [uid]
      );
    }

    res.json({ user: employee });
  } catch (error) {
    console.error("Current user retrieval error:", error);
    res.status(500).json({
      error: "Failed to retrieve current user.",
    });
  }
});

// 社員別設定の取得
router.get("/user-settings", requireAuth, async (_req: Request, res: Response) => {
  try {
    const userId = res.locals.userId;

    const result = await pool.query(
      `
      SELECT layout_json, last_filters, last_tabs, updated_at
      FROM employee.user_settings
      WHERE user_id = $1
      `,
      [userId]
    );

    res.json({
      settings: result.rows[0] ?? null,
    });
  } catch (error) {
    console.error("User settings retrieval error:", error);
    res.status(500).json({
      error: "Failed to retrieve user settings.",
    });
  }
});

// 社員別設定の保存
router.put("/user-settings", requireAuth, async (req: Request, res: Response) => {
  const body = req.body as Partial<UserSettingsInput>;

  if (
    !body ||
    !Object.prototype.hasOwnProperty.call(body, "layout_json") ||
    !Object.prototype.hasOwnProperty.call(body, "last_filters") ||
    !Object.prototype.hasOwnProperty.call(body, "last_tabs")
  ) {
    res.status(400).json({ error: "Invalid user settings." });
    return;
  }

  try {
    const userId = res.locals.userId;

    const result = await pool.query(
      `
      INSERT INTO employee.user_settings (
        user_id, layout_json, last_filters, last_tabs, updated_at
      )
      VALUES ($1, $2::jsonb, $3::jsonb, $4::jsonb, NOW())
      ON CONFLICT (user_id)
      DO UPDATE SET
        layout_json = EXCLUDED.layout_json,
        last_filters = EXCLUDED.last_filters,
        last_tabs = EXCLUDED.last_tabs,
        updated_at = NOW()
      RETURNING layout_json, last_filters, last_tabs, updated_at
      `,
      [
        userId,
        JSON.stringify(body.layout_json),
        JSON.stringify(body.last_filters),
        JSON.stringify(body.last_tabs),
      ]
    );

    res.json({ settings: result.rows[0] });
  } catch (error) {
    console.error("User settings save error:", error);
    res.status(500).json({
      error: "Failed to save user settings.",
    });
  }
});

// ログイン履歴の記録
router.post("/auth/login-history", requireAuth, async (_req: Request, res: Response) => {
  try {
    const userId = res.locals.userId;

    await pool.query(
      `
      INSERT INTO system.user_login_history (user_id, user_name, login_at)
      SELECT id, name, NOW()
      FROM employee.users
      WHERE id = $1
        AND enabled = TRUE
        AND deleted_at IS NULL
      `,
      [userId]
    );

    res.status(201).json({
      message: "Login history recorded.",
    });
  } catch (error) {
    console.error("Login history error:", error);
    res.status(500).json({
      error: "Failed to record login history.",
    });
  }
});

// ログアウト履歴の記録
router.post("/auth/logout-history", requireAuth, async (_req: Request, res: Response) => {
  try {
    const userId = res.locals.userId;

    await pool.query(
      `
      INSERT INTO system.user_logout_history (user_id, user_name, logout_at)
      SELECT id, name, NOW()
      FROM employee.users
      WHERE id = $1
      `,
      [userId]
    );

    res.status(201).json({
      message: "Logout history recorded.",
    });
  } catch (error) {
    console.error("Logout history error:", error);
    res.status(500).json({
      error: "Failed to record logout history.",
    });
  }
});

export default router;
