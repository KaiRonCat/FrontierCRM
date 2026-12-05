import { Router } from "express";
import { pool } from "./postgres-conn.js";
import { requireAuth, requireAdmin } from "./admin-auth.js";

const router = Router();

interface BulkDealerItem {
  id: string | null;
  name: string;
  is_internal: boolean;
}

router.use(requireAuth);

// 販売店・営業所一覧取得
router.get("/", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id::text AS id,
        name,
        sort_no,
        is_internal
      FROM master.dealer_master
      ORDER BY sort_no, name
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Dealer list error:", error);

    res.status(500).json({
      error: "販売店・営業所一覧を取得できませんでした。",
    });
  }
});

// 販売店・営業所の新規登録
router.post("/", requireAdmin, async (req, res) => {
  const { name, is_internal } = req.body;

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof is_internal !== "boolean"
  ) {
    res.status(400).json({
      error: "登録内容が正しくありません。",
    });
    return;
  }

  try {
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      await client.query(`
        LOCK TABLE master.dealer_master
        IN SHARE ROW EXCLUSIVE MODE
      `);

      const duplicate = await client.query(
        `
        SELECT id
        FROM master.dealer_master
        WHERE name = $1
        `,
        [name.trim()]
      );

      if (duplicate.rows.length > 0) {
        await client.query("ROLLBACK");

        res.status(409).json({
          error: "同じ名称が既に登録されています。",
        });
        return;
      }

      const result = await client.query(
        `
        INSERT INTO master.dealer_master (
          name,
          sort_no,
          is_internal
        )
        VALUES (
          $1,
          (
            SELECT COALESCE(MAX(sort_no), 0) + 1
            FROM master.dealer_master
          ),
          $2
        )
        RETURNING id::text AS id
        `,
        [name.trim(), is_internal]
      );

      await client.query("COMMIT");

      res.status(201).json({
        success: true,
        id: result.rows[0].id,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Dealer create error:", error);

    res.status(500).json({
      error: "販売店・営業所を登録できませんでした。",
    });
  }
});

// 販売店・営業所の一括保存
router.put("/bulk", requireAdmin, async (req, res) => {
  const { items } = req.body ?? {};

  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    items.length > 500
  ) {
    res.status(400).json({
      error: "保存内容が正しくありません。",
    });
    return;
  }

  const dealers: BulkDealerItem[] = [];

  for (const item of items) {
    if (
      !item ||
      typeof item !== "object" ||
      (
        item.id !== null &&
        (
          typeof item.id !== "string" ||
          !/^\d+$/.test(item.id)
        )
      ) ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      typeof item.is_internal !== "boolean"
    ) {
      res.status(400).json({
        error: "保存内容が正しくありません。",
      });
      return;
    }

    dealers.push({
      id: item.id,
      name: item.name.trim(),
      is_internal: item.is_internal,
    });
  }

  const names = dealers.map((item) => item.name);

  if (new Set(names).size !== names.length) {
    res.status(409).json({
      error: "同じ名称が複数登録されています。",
    });
    return;
  }

  const existingIds = dealers
    .map((item) => item.id)
    .filter((id): id is string => id !== null);

  if (
    new Set(existingIds).size !== existingIds.length
  ) {
    res.status(400).json({
      error: "保存対象が重複しています。",
    });
    return;
  }

  try {
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      await client.query(`
        LOCK TABLE master.dealer_master
        IN SHARE ROW EXCLUSIVE MODE
      `);

      const existing = await client.query(`
        SELECT id::text AS id
        FROM master.dealer_master
      `);

      const currentIds = new Set(
        existing.rows.map((row) => row.id)
      );

      // 既存データの不足・不一致を確認
      if (
        existingIds.length !== existing.rows.length ||
        !existingIds.every((id) => currentIds.has(id))
      ) {
        await client.query("ROLLBACK");

        res.status(409).json({
          error:
            "一覧が変更されています。再読み込みしてください。",
        });
        return;
      }

      // 新規登録・更新・表示順を一括保存
      for (const [index, item] of dealers.entries()) {
        const sortNo = index + 1;

        if (item.id === null) {
          await client.query(
            `
            INSERT INTO master.dealer_master (
              name,
              sort_no,
              is_internal
            )
            VALUES ($1, $2, $3)
            `,
            [
              item.name,
              sortNo,
              item.is_internal,
            ]
          );
        } else {
          await client.query(
            `
            UPDATE master.dealer_master
            SET
              name = $1,
              sort_no = $2,
              is_internal = $3
            WHERE id = $4
            `,
            [
              item.name,
              sortNo,
              item.is_internal,
              item.id,
            ]
          );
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
    console.error("Dealer bulk save error:", error);

    res.status(500).json({
      error: "販売店・営業所を一括保存できませんでした。",
    });
  }
});

// 表示順の保存
router.put("/reorder", requireAdmin, async (req, res) => {
  const { ids } = req.body;

  if (
    !Array.isArray(ids) ||
    !ids.every(
      (id) =>
        typeof id === "string" &&
        /^\d+$/.test(id)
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

      await client.query(`
        LOCK TABLE master.dealer_master
        IN SHARE ROW EXCLUSIVE MODE
      `);

      const existing = await client.query(`
        SELECT id::text AS id
        FROM master.dealer_master
      `);

      const existingIds = new Set(
        existing.rows.map((row) => row.id)
      );

      if (
        ids.length !== existing.rows.length ||
        !ids.every(
          (id: string) => existingIds.has(id)
        )
      ) {
        await client.query("ROLLBACK");

        res.status(409).json({
          error: "一覧が変更されています。再読み込みしてください。",
        });
        return;
      }

      for (let index = 0; index < ids.length; index++) {
        await client.query(
          `
          UPDATE master.dealer_master
          SET sort_no = $1
          WHERE id = $2
          `,
          [index + 1, ids[index]]
        );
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
    console.error("Dealer reorder error:", error);

    res.status(500).json({
      error: "表示順を保存できませんでした。",
    });
  }
});

// 販売店・営業所の更新
router.put("/:id", requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, is_internal } = req.body;

  if (
    typeof id !== "string" ||
    !/^\d+$/.test(id) ||
    typeof name !== "string" ||
    !name.trim() ||
    typeof is_internal !== "boolean"
  ) {
    res.status(400).json({
      error: "更新内容が正しくありません。",
    });
    return;
  }

  try {
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      await client.query(`
        LOCK TABLE master.dealer_master
        IN SHARE ROW EXCLUSIVE MODE
      `);

      const existing = await client.query(
        `
        SELECT id
        FROM master.dealer_master
        WHERE id = $1
        `,
        [id]
      );

      if (existing.rows.length === 0) {
        await client.query("ROLLBACK");

        res.status(404).json({
          error: "販売店・営業所が見つかりません。",
        });
        return;
      }

      const duplicate = await client.query(
        `
        SELECT id
        FROM master.dealer_master
        WHERE name = $1
          AND id <> $2
        `,
        [name.trim(), id]
      );

      if (duplicate.rows.length > 0) {
        await client.query("ROLLBACK");

        res.status(409).json({
          error: "同じ名称が既に登録されています。",
        });
        return;
      }

      await client.query(
        `
        UPDATE master.dealer_master
        SET
          name = $1,
          is_internal = $2
        WHERE id = $3
        `,
        [name.trim(), is_internal, id]
      );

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
    console.error("Dealer update error:", error);

    res.status(500).json({
      error: "販売店・営業所を更新できませんでした。",
    });
  }
});

export default router;