import { Router, Request, Response } from "express";
import { requireAdmin } from "./admin-auth.js";
import { pool } from "./postgres-conn.js";

const router = Router();

router.use(requireAdmin);

// 営業地区・都道府県・市区町村・担当者を取得
router.get("/", async (_req: Request, res: Response) => {
  try {
    const [areas, prefectures, cities, staff] = await Promise.all([
      pool.query(`
        SELECT
          id,
          prefecture_code,
          name,
          memo,
          enabled,
          sort_no AS sort_order
        FROM master.sales_areas
        ORDER BY prefecture_code, sort_no, id
      `),
      pool.query(`
        SELECT
          code,
          name,
          visible,
          sort_order
        FROM master.prefectures
        ORDER BY sort_order, code
      `),
      pool.query(`
        SELECT
          id,
          parent_id,
          prefecture_code,
          base_city_code,
          name,
          sales_area_id,
          user_id,
          enabled
        FROM master.cities
        ORDER BY prefecture_code, parent_id NULLS FIRST, id
      `),
      pool.query(`
        SELECT
          id,
          code,
          name,
          name_short,
          branch,
          enabled,
          is_employee
        FROM employee.users
        WHERE deleted_at IS NULL
        ORDER BY code, id
      `),
    ]);

    res.json({
      areas: areas.rows,
      prefectures: prefectures.rows,
      cities: cities.rows,
      staff: staff.rows,
    });
  } catch (error) {
    console.error("営業地区データ取得エラー:", error);
    res.status(500).json({ error: "営業地区データを取得できませんでした。" });
  }
});

// 営業地区を新規登録
router.post("/areas", async (req: Request, res: Response) => {
  const { prefecture_code, name } = req.body;

  if (!prefecture_code || !name?.trim()) {
    res.status(400).json({ error: "都道府県と営業地区名を指定してください。" });
    return;
  }

  try {
    const duplicate = await pool.query(
      `SELECT id FROM master.sales_areas
       WHERE prefecture_code = $1 AND name = $2`,
      [prefecture_code, name.trim()]
    );

    if (duplicate.rowCount) {
      res.status(409).json({ error: "同じ営業地区名が既に登録されています。" });
      return;
    }

    const result = await pool.query(
      `INSERT INTO master.sales_areas
         (prefecture_code, name, enabled, sort_no, created_at, updated_at)
       VALUES (
         $1, $2, true,
         COALESCE((
           SELECT MAX(sort_no) + 1
           FROM master.sales_areas
           WHERE prefecture_code = $1
         ), 0),
         NOW(), NOW()
       )
       RETURNING id, prefecture_code, name, memo, enabled, sort_no AS sort_order`,
      [prefecture_code, name.trim()]
    );

    res.status(201).json({ area: result.rows[0] });
  } catch (error) {
    console.error("営業地区登録エラー:", error);
    res.status(500).json({ error: "営業地区を登録できませんでした。" });
  }
});

// 営業地区名・メモを更新
router.put("/areas/:id", async (req: Request, res: Response) => {
  const { name, memo } = req.body;

  if (!name?.trim()) {
    res.status(400).json({ error: "営業地区名を指定してください。" });
    return;
  }

  try {
    const result = await pool.query(
      `UPDATE master.sales_areas
       SET name = $1, memo = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING id, prefecture_code, name, memo, enabled, sort_no AS sort_order`,
      [name.trim(), memo ?? null, req.params.id]
    );

    if (!result.rowCount) {
      res.status(404).json({ error: "営業地区が見つかりません。" });
      return;
    }

    res.json({ area: result.rows[0] });
  } catch (error) {
    console.error("営業地区更新エラー:", error);
    res.status(500).json({ error: "営業地区を更新できませんでした。" });
  }
});

// 営業地区の有効・無効を切り替え
router.patch("/areas/:id/enabled", async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `UPDATE master.sales_areas
       SET enabled = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, enabled`,
      [Boolean(req.body.enabled), req.params.id]
    );

    if (!result.rowCount) {
      res.status(404).json({ error: "営業地区が見つかりません。" });
      return;
    }

    res.json({ area: result.rows[0] });
  } catch (error) {
    console.error("営業地区状態更新エラー:", error);
    res.status(500).json({ error: "営業地区の状態を更新できませんでした。" });
  }
});

// 営業地区の並び順を更新
router.patch("/areas/reorder", async (req: Request, res: Response) => {
  const { ids } = req.body;

  if (!Array.isArray(ids)) {
    res.status(400).json({ error: "並び順データが不正です。" });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    for (let index = 0; index < ids.length; index++) {
      await client.query(
        `UPDATE master.sales_areas
         SET sort_no = $1, updated_at = NOW()
         WHERE id = $2`,
        [index, ids[index]]
      );
    }

    await client.query("COMMIT");
    res.json({ success: true });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("営業地区並び順更新エラー:", error);
    res.status(500).json({ error: "営業地区の並び順を更新できませんでした。" });
  } finally {
    client.release();
  }
});

// 市区町村を営業地区に割り当て・解除
router.patch("/cities/:id/area", async (req: Request, res: Response) => {
  const salesAreaId = req.body.sales_area_id ?? null;

  try {
    const result = await pool.query(
      `UPDATE master.cities
       SET sales_area_id = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, sales_area_id`,
      [salesAreaId, req.params.id]
    );

    if (!result.rowCount) {
      res.status(404).json({ error: "市区町村が見つかりません。" });
      return;
    }

    res.json({ city: result.rows[0] });
  } catch (error) {
    console.error("市区町村割り当て更新エラー:", error);
    res.status(500).json({ error: "市区町村の割り当てを更新できませんでした。" });
  }
});

// 市区町村の有効・無効を切り替え
router.patch("/cities/:id/enabled", async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `UPDATE master.cities
       SET enabled = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, enabled`,
      [Boolean(req.body.enabled), req.params.id]
    );

    if (!result.rowCount) {
      res.status(404).json({ error: "市区町村が見つかりません。" });
      return;
    }

    res.json({ city: result.rows[0] });
  } catch (error) {
    console.error("市区町村状態更新エラー:", error);
    res.status(500).json({ error: "市区町村の状態を更新できませんでした。" });
  }
});

// 市区町村の担当者を割り当て・解除
router.patch("/cities/:id/user", async (req: Request, res: Response) => {
  const userId = req.body.user_id ?? null;

  try {
    const result = await pool.query(
      `UPDATE master.cities
       SET user_id = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, user_id`,
      [userId, req.params.id]
    );

    if (!result.rowCount) {
      res.status(404).json({ error: "市区町村が見つかりません。" });
      return;
    }

    res.json({ city: result.rows[0] });
  } catch (error) {
    console.error("担当者割り当て更新エラー:", error);
    res.status(500).json({ error: "担当者の割り当てを更新できませんでした。" });
  }
});

// 子地区を新規登録
router.post("/cities/:id/children", async (req: Request, res: Response) => {
  const name = req.body.name?.trim();

  if (!name) {
    res.status(400).json({ error: "子地区名を指定してください。" });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // IDの重複を防ぐため、市区町村テーブルへの登録を排他制御
    await client.query("LOCK TABLE master.cities IN EXCLUSIVE MODE");

    const parentResult = await client.query(
      `SELECT id, prefecture_code, base_city_code, parent_id
       FROM master.cities
       WHERE id = $1
       FOR UPDATE`,
      [req.params.id]
    );

    if (!parentResult.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "親となる市区町村が見つかりません。" });
      return;
    }

    const parent = parentResult.rows[0];

    if (parent.parent_id !== null) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "子地区の下に子地区は登録できません。" });
      return;
    }

    const duplicate = await client.query(
      `SELECT id
       FROM master.cities
       WHERE parent_id = $1 AND name = $2`,
      [parent.id, name]
    );

    if (duplicate.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "同じ名前の子地区が既に登録されています。" });
      return;
    }

    const idResult = await client.query(
      `SELECT COALESCE(MAX(id), 0) + 1 AS next_id
       FROM master.cities`
    );

    const nextId = idResult.rows[0].next_id;

    const childResult = await client.query(
      `INSERT INTO master.cities (
         id,
         parent_id,
         prefecture_code,
         base_city_code,
         name,
         user_id,
         enabled,
         sales_area_id,
         created_at,
         updated_at
       )
       VALUES ($1, $2, $3, $4, $5, NULL, true, NULL, NOW(), NOW())
       RETURNING
         id,
         parent_id,
         prefecture_code,
         base_city_code,
         name,
         sales_area_id,
         user_id,
         enabled`,
      [
        nextId,
        parent.id,
        parent.prefecture_code,
        parent.base_city_code,
        name,
      ]
    );

    await client.query(
      `UPDATE master.cities
       SET enabled = false, sales_area_id = NULL, updated_at = NOW()
       WHERE id = $1`,
      [parent.id]
    );

    await client.query("COMMIT");
    res.status(201).json({ city: childResult.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("子地区登録エラー:", error);
    res.status(500).json({ error: "子地区を登録できませんでした。" });
  } finally {
    client.release();
  }
});

// 市区町村が会社で使用されている件数を取得
router.get("/cities/:id/usage", async (req: Request, res: Response) => {
  try {
    const cityResult = await pool.query(
      `SELECT id FROM master.cities WHERE id = $1`,
      [req.params.id]
    );

    if (!cityResult.rowCount) {
      res.status(404).json({ error: "市区町村が見つかりません。" });
      return;
    }

    const usageResult = await pool.query(
      `SELECT COUNT(*)::integer AS usage_count
       FROM customer.companies
       WHERE city_id = $1`,
      [req.params.id]
    );

    res.json({ usage_count: usageResult.rows[0].usage_count });
  } catch (error) {
    console.error("市区町村使用件数取得エラー:", error);
    res.status(500).json({ error: "市区町村の使用件数を取得できませんでした。" });
  }
});

// 子地区を削除
router.delete("/cities/:id", async (req: Request, res: Response) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const cityResult = await client.query(
      `SELECT id, parent_id
       FROM master.cities
       WHERE id = $1
       FOR UPDATE`,
      [req.params.id]
    );

    if (!cityResult.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "市区町村が見つかりません。" });
      return;
    }

    const city = cityResult.rows[0];

    if (city.parent_id === null) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "親となる市区町村は削除できません。" });
      return;
    }

    const usageResult = await client.query(
      `SELECT COUNT(*)::integer AS usage_count
       FROM customer.companies
       WHERE city_id = $1`,
      [req.params.id]
    );

    const usageCount = usageResult.rows[0].usage_count;

    if (usageCount > 0) {
      await client.query("ROLLBACK");
      res.status(409).json({
        error: "会社で使用されているため削除できません。",
        usage_count: usageCount,
      });
      return;
    }

    await client.query(
      `DELETE FROM master.cities WHERE id = $1`,
      [req.params.id]
    );

    const remainingChildren = await client.query(
      `SELECT COUNT(*)::integer AS child_count
       FROM master.cities
       WHERE parent_id = $1`,
      [city.parent_id]
    );

    if (remainingChildren.rows[0].child_count === 0) {
      await client.query(
        `UPDATE master.cities
         SET enabled = true, updated_at = NOW()
         WHERE id = $1`,
        [city.parent_id]
      );
    }

    await client.query("COMMIT");
    res.json({ success: true });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("子地区削除エラー:", error);
    res.status(500).json({ error: "子地区を削除できませんでした。" });
  } finally {
    client.release();
  }
});

// 都道府県の表示・並び順を更新
router.patch("/prefectures/settings", async (req: Request, res: Response) => {
  const { settings } = req.body;

  if (!Array.isArray(settings)) {
    res.status(400).json({ error: "都道府県設定が不正です。" });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    for (const item of settings) {
      await client.query(
        `UPDATE master.prefectures
         SET visible = $1, sort_order = $2, updated_at = NOW()
         WHERE code = $3`,
        [Boolean(item.visible), item.sort_order, item.code]
      );
    }

    await client.query("COMMIT");
    res.json({ success: true });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("都道府県設定更新エラー:", error);
    res.status(500).json({ error: "都道府県設定を更新できませんでした。" });
  } finally {
    client.release();
  }
});

export default router;