import { Router } from "express";
import { pool } from "./postgres-conn.js";
import { requireAdmin } from "./admin-auth.js";

const router = Router();

router.use(requireAdmin);

// ソフトウェア一覧取得
router.get("/", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id::text AS id,
        maker,
        group_code AS code,
        name,
        name_short,
        type,
        purpose,
        sort_no,
        visible,
        created_at,
        deleted_at
      FROM master.software
      WHERE deleted_at IS NULL
      ORDER BY sort_no, group_code
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Software list error:", error);

    res.status(500).json({
      error: "ソフトウェア一覧を取得できませんでした。",
    });
  }
});

// ソフトウェア新規登録
router.post("/", async (req, res) => {
  try {
    const {
      maker,
      code,
      name,
      name_short,
      type,
      purpose,
      sort_no,
      visible,
    } = req.body;

    if (
      visible !== undefined &&
      typeof visible !== "boolean"
    ) {
      res.status(400).json({
        error: "プルダウン表示設定が不正です。",
      });
      return;
    }

    const result = await pool.query(
      `
      INSERT INTO master.software (
        maker,
        group_code,
        name,
        name_short,
        type,
        purpose,
        sort_no,
        visible,
        created_at,
        deleted_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        CURRENT_TIMESTAMP,
        NULL
      )
      RETURNING id::text AS id
      `,
      [
        maker,
        code,
        name,
        name_short,
        type,
        purpose,
        sort_no,
        visible !== false,
      ]
    );

    res.status(201).json({
      success: true,
      id: result.rows[0].id,
    });
  } catch (error) {
    console.error("Software create error:", error);

    res.status(500).json({
      error: "ソフトウェアを登録できませんでした。",
    });
  }
});

// ソフトウェア表示順の保存
router.put("/reorder", async (req, res) => {
  const { ids } = req.body;

  if (
    !Array.isArray(ids) ||
    !ids.every(
      (id) => typeof id === "string" && /^\d+$/.test(id)
    ) ||
    new Set(ids).size !== ids.length
  ) {
    res.status(400).json({
      error: "表示順の指定が正しくありません。",
    });
    return;
  }

  try {
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      for (let index = 0; index < ids.length; index++) {
        const result = await client.query(
          `
          UPDATE master.software
          SET sort_no = $1
          WHERE id = $2
            AND deleted_at IS NULL
          `,
          [index + 1, ids[index]]
        );

        if (result.rowCount !== 1) {
          throw new Error("Software not found.");
        }
      }

      await client.query("COMMIT");

      res.json({
        success: true,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Software reorder error:", error);

    res.status(500).json({
      error: "表示順を保存できませんでした。",
    });
  }
});

// ソフトウェア更新
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const {
      maker,
      code,
      name,
      name_short,
      type,
      purpose,
      sort_no,
      visible,
    } = req.body;

    // プルダウン表示設定の検証
    if (
      visible !== undefined &&
      typeof visible !== "boolean"
    ) {
      res.status(400).json({
        error: "プルダウン表示設定が不正です。",
      });
      return;
    }

    // 一覧のチェックボックスからの変更
    // visibleのみを更新する
    if (
      Object.keys(req.body).length === 1 &&
      typeof visible === "boolean"
    ) {
      const result = await pool.query(
        `
        UPDATE master.software
        SET visible = $1
        WHERE id = $2
          AND deleted_at IS NULL
        `,
        [
          visible,
          id,
        ]
      );

      if (result.rowCount === 0) {
        res.status(404).json({
          error: "ソフトウェアが見つかりません。",
        });
        return;
      }

      res.json({
        success: true,
      });

      return;
    }

    // 編集モーダルからの変更
    const result = await pool.query(
      `
      UPDATE master.software
      SET
        maker = $1,
        group_code = $2,
        name = $3,
        name_short = $4,
        type = $5,
        purpose = $6,
        sort_no = $7,
        visible = COALESCE($8::boolean, visible)
      WHERE id = $9
        AND deleted_at IS NULL
      `,
      [
        maker,
        code,
        name,
        name_short,
        type,
        purpose,
        sort_no,
        typeof visible === "boolean"
          ? visible
          : null,
        id,
      ]
    );

    if (result.rowCount === 0) {
      res.status(404).json({
        error: "ソフトウェアが見つかりません。",
      });
      return;
    }

    res.json({
      success: true,
    });
  } catch (error) {
    console.error("Software update error:", error);

    res.status(500).json({
      error: "ソフトウェアを更新できませんでした。",
    });
  }
});

// ソフトウェア論理削除
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `
      UPDATE master.software
      SET deleted_at = CURRENT_TIMESTAMP
      WHERE id = $1
        AND deleted_at IS NULL
      `,
      [id]
    );

    if (result.rowCount === 0) {
      res.status(404).json({
        error: "ソフトウェアが見つかりません。",
      });
      return;
    }

    res.json({
      success: true,
    });
  } catch (error) {
    console.error("Software delete error:", error);

    res.status(500).json({
      error: "ソフトウェアを削除できませんでした。",
    });
  }
});

export default router;
