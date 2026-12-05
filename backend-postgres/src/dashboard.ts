import { Router } from "express";
import { pool } from "./postgres-conn.js";
import { requireAuth } from "./admin-auth.js";

const router = Router();

router.use(requireAuth);

// ユーザー設定取得
router.get("/settings", async (_req, res) => {
  try {
    const result = await pool.query(
      `
      SELECT layout_json
      FROM employee.user_settings
      WHERE user_id = $1
      `,
      [res.locals.userId]
    );

    res.json({
      layout_json: result.rows[0]?.layout_json ?? {},
    });
  } catch (error) {
    console.error("Dashboard settings load error:", error);

    res.status(500).json({
      error: "Failed to load dashboard settings.",
    });
  }
});

// ユーザー設定保存
router.put("/settings", async (req, res) => {
  const { device, widgets } = req.body ?? {};

  if (
    (device !== "pc" && device !== "mobile") ||
    !Array.isArray(widgets)
  ) {
    res.status(400).json({
      error: "Invalid dashboard settings.",
    });
    return;
  }

  try {
    const initialLayout = {
      pc: {
        dashboard: { widgets },
      },
      mobile: {
        dashboard: { widgets },
      },
    };

    await pool.query(
      `
      INSERT INTO employee.user_settings AS settings (
        user_id,
        layout_json,
        last_filters,
        last_tabs,
        updated_at
      )
      VALUES (
        $1,
        $2::jsonb,
        '{}'::jsonb,
        '{}'::jsonb,
        CURRENT_TIMESTAMP
      )
      ON CONFLICT (user_id)
      DO UPDATE SET
        layout_json =
          COALESCE(settings.layout_json, '{}'::jsonb)
          || jsonb_build_object(
            $3::text,
            COALESCE(
              settings.layout_json -> ($3::text),
              '{}'::jsonb
            )
            || jsonb_build_object(
              'dashboard',
              COALESCE(
                settings.layout_json
                  -> ($3::text)
                  -> 'dashboard',
                '{}'::jsonb
              )
              || jsonb_build_object(
                'widgets',
                $4::jsonb
              )
            )
          ),
        updated_at = CURRENT_TIMESTAMP
      `,
      [
        res.locals.userId,
        JSON.stringify(initialLayout),
        device,
        JSON.stringify(widgets),
      ]
    );

    res.json({ success: true });
  } catch (error) {
    console.error("Dashboard settings save error:", error);

    res.status(500).json({
      error: "Failed to save dashboard settings.",
    });
  }
});

// 連絡事項取得
router.get("/notices", async (_req, res) => {
  try {
    const result = await pool.query(
      `
      SELECT
        id,
        office,
        text
      FROM system.office_notices
      ORDER BY office, id
      `
    );

    res.json({
      notices: result.rows,
    });
  } catch (error) {
    console.error("Office notices load error:", error);

    res.status(500).json({
      error: "Failed to load office notices.",
    });
  }
});

// 連絡事項更新
router.put("/notices/:id", async (req, res) => {
  const id = req.params.id;
  const text = req.body?.text;

  if (
    typeof id !== "string" ||
    !/^\d+$/.test(id) ||
    typeof text !== "string" ||
    text.trim() === ""
  ) {
    res.status(400).json({
      error: "Invalid office notice.",
    });
    return;
  }

  try {
    const result = await pool.query(
      `
      UPDATE system.office_notices
      SET text = $1
      WHERE id = $2
      `,
      [text.trim(), id]
    );

    if (result.rowCount === 0) {
      res.status(404).json({
        error: "Office notice not found.",
      });
      return;
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Office notice update error:", error);

    res.status(500).json({
      error: "Failed to update office notice.",
    });
  }
});

export default router;