import { Router, Request, Response } from "express";
import { requireAdmin } from "./admin-auth.js";
import { pool } from "./postgres-conn.js";

const router = Router();

router.use(requireAdmin);

// 営業エリア取得項目
const areaFields = `
  id,
  prefecture_code,
  name,
  memo,
  enabled,
  user_id,
  sort_no AS sort_order
`;

// IDの検証
function validId(value: unknown): boolean {
  const text = String(value ?? "");

  return (
    /^[1-9][0-9]{0,18}$/.test(text) &&
    BigInt(text) <= 9223372036854775807n
  );
}

// 営業エリア・都道府県・市区町村・担当者を取得
router.get("/", async (_req: Request, res: Response) => {
  try {
    const [areas, prefectures, cities, staff] = await Promise.all([
      pool.query(`
        SELECT ${areaFields}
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
          prefecture_code,
          base_city_code,
          city_code,
          name,
          sales_area_id,
          enabled
        FROM master.cities
        ORDER BY prefecture_code, city_code, id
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
    console.error("営業エリア取得エラー:", error);

    res.status(500).json({
      error: "営業エリアデータを取得できませんでした。",
    });
  }
});

// 営業エリアを新規登録
router.post("/areas", async (req: Request, res: Response) => {
  const { prefecture_code, name } = req.body ?? {};

  if (
    !prefecture_code ||
    typeof name !== "string" ||
    !name.trim()
  ) {
    res.status(400).json({
      error: "都道府県と営業エリア名を指定してください。",
    });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(`
      LOCK TABLE master.sales_areas
      IN SHARE ROW EXCLUSIVE MODE
    `);

    const duplicate = await client.query(
      `SELECT id
       FROM master.sales_areas
       WHERE prefecture_code = $1
         AND name = $2`,
      [prefecture_code, name.trim()]
    );

    if (duplicate.rowCount) {
      await client.query("ROLLBACK");

      res.status(409).json({
        error: "同じ営業エリア名が既に登録されています。",
      });
      return;
    }

    const result = await client.query(
      `INSERT INTO master.sales_areas (
         prefecture_code,
         name,
         enabled,
         user_id,
         sort_no,
         created_at,
         updated_at
       )
       VALUES (
         $1,
         $2,
         true,
         NULL,
         COALESCE((
           SELECT MAX(sort_no) + 1
           FROM master.sales_areas
           WHERE prefecture_code = $1
         ), 0),
         NOW(),
         NOW()
       )
       RETURNING ${areaFields}`,
      [prefecture_code, name.trim()]
    );

    await client.query("COMMIT");

    res.status(201).json({
      area: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("営業エリア登録エラー:", error);

    res.status(500).json({
      error: "営業エリアを登録できませんでした。",
    });
  } finally {
    client.release();
  }
});

// 営業エリア名・メモを更新
router.put("/areas/:id", async (req: Request, res: Response) => {
  const { name, memo } = req.body ?? {};

  if (
    typeof name !== "string" ||
    !name.trim()
  ) {
    res.status(400).json({
      error: "営業エリア名を指定してください。",
    });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(`
      LOCK TABLE master.sales_areas
      IN SHARE ROW EXCLUSIVE MODE
    `);

    const duplicate = await client.query(
      `SELECT other.id
       FROM master.sales_areas other
       JOIN master.sales_areas target
         ON target.prefecture_code = other.prefecture_code
       WHERE target.id = $1
         AND other.id <> target.id
         AND other.name = $2`,
      [req.params.id, name.trim()]
    );

    if (duplicate.rowCount) {
      await client.query("ROLLBACK");

      res.status(409).json({
        error: "同じ営業エリア名が既に登録されています。",
      });
      return;
    }

    const result = await client.query(
      `UPDATE master.sales_areas
       SET name = $1,
           memo = $2,
           updated_at = NOW()
       WHERE id = $3
       RETURNING ${areaFields}`,
      [
        name.trim(),
        memo ?? null,
        req.params.id,
      ]
    );

    if (!result.rowCount) {
      await client.query("ROLLBACK");

      res.status(404).json({
        error: "営業エリアが見つかりません。",
      });
      return;
    }

    // 会社側の営業エリア名も更新
    await client.query(
      `UPDATE customer.companies
       SET sales_area_name = $1,
           updated_at = NOW()
       WHERE sales_area_id = $2`,
      [name.trim(), req.params.id]
    );

    await client.query("COMMIT");

    res.json({
      area: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("営業エリア更新エラー:", error);

    res.status(500).json({
      error: "営業エリアを更新できませんでした。",
    });
  } finally {
    client.release();
  }
});

// 営業エリアの有効・無効を切り替え
router.patch(
  "/areas/:id/enabled",
  async (req: Request, res: Response) => {
    if (typeof req.body.enabled !== "boolean") {
      res.status(400).json({
        error: "営業エリアの状態が不正です。",
      });
      return;
    }

    try {
      const result = await pool.query(
        `UPDATE master.sales_areas
         SET enabled = $1,
             updated_at = NOW()
         WHERE id = $2
         RETURNING ${areaFields}`,
        [
          req.body.enabled,
          req.params.id,
        ]
      );

      if (!result.rowCount) {
        res.status(404).json({
          error: "営業エリアが見つかりません。",
        });
        return;
      }

      res.json({
        area: result.rows[0],
      });
    } catch (error) {
      console.error("営業エリア状態更新エラー:", error);

      res.status(500).json({
        error: "営業エリアの状態を更新できませんでした。",
      });
    }
  }
);

// 営業エリアの並び順を更新
router.patch(
  "/areas/reorder",
  async (req: Request, res: Response) => {
    const { ids } = req.body ?? {};

    if (
      !Array.isArray(ids) ||
      !ids.every(validId) ||
      new Set(ids.map(String)).size !== ids.length
    ) {
      res.status(400).json({
        error: "並び順データが不正です。",
      });
      return;
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      await client.query(`
        LOCK TABLE master.sales_areas
        IN SHARE ROW EXCLUSIVE MODE
      `);

      if (ids.length > 0) {
        const areas = await client.query(
          `SELECT id, prefecture_code
           FROM master.sales_areas
           WHERE id = ANY($1::bigint[])`,
          [ids]
        );

        if (
          areas.rows.length !== ids.length ||
          new Set(
            areas.rows.map(
              (row) => row.prefecture_code
            )
          ).size !== 1
        ) {
          await client.query("ROLLBACK");

          res.status(400).json({
            error: "並び替え対象の営業エリアが不正です。",
          });
          return;
        }

        const count = await client.query(
          `SELECT COUNT(*)::integer AS count
           FROM master.sales_areas
           WHERE prefecture_code = $1`,
          [areas.rows[0].prefecture_code]
        );

        if (count.rows[0].count !== ids.length) {
          await client.query("ROLLBACK");

          res.status(400).json({
            error: "都道府県内の全営業エリアを指定してください。",
          });
          return;
        }
      }

      for (let index = 0; index < ids.length; index++) {
        await client.query(
          `UPDATE master.sales_areas
           SET sort_no = $1,
               updated_at = NOW()
           WHERE id = $2`,
          [index, ids[index]]
        );
      }

      await client.query("COMMIT");

      res.json({
        success: true,
      });
    } catch (error) {
      await client.query("ROLLBACK");

      console.error("営業エリア並び順更新エラー:", error);

      res.status(500).json({
        error: "営業エリアの並び順を更新できませんでした。",
      });
    } finally {
      client.release();
    }
  }
);

// 営業エリアの担当者を設定・解除
router.patch(
  "/areas/:id/user",
  async (req: Request, res: Response) => {
    const userId = req.body.user_id ?? null;

    if (userId !== null && !validId(userId)) {
      res.status(400).json({
        error: "担当者IDが不正です。",
      });
      return;
    }

    try {
      if (userId !== null) {
        const userResult = await pool.query(
          `SELECT id
           FROM employee.users
           WHERE id = $1
             AND deleted_at IS NULL
             AND enabled = true
             AND is_employee = true`,
          [userId]
        );

        if (!userResult.rowCount) {
          res.status(400).json({
            error: "有効な担当者を指定してください。",
          });
          return;
        }
      }

      const result = await pool.query(
        `UPDATE master.sales_areas
         SET user_id = $1,
             updated_at = NOW()
         WHERE id = $2
         RETURNING ${areaFields}`,
        [
          userId,
          req.params.id,
        ]
      );

      if (!result.rowCount) {
        res.status(404).json({
          error: "営業エリアが見つかりません。",
        });
        return;
      }

      res.json({
        area: result.rows[0],
      });
    } catch (error) {
      console.error("営業エリア担当者更新エラー:", error);

      res.status(500).json({
        error: "担当者を更新できませんでした。",
      });
    }
  }
);

// 市区町村・独自地区の一括振分・解除
router.patch(
  "/areas/:id/cities",
  async (req: Request, res: Response) => {
    const { city_ids } = req.body ?? {};

    if (
      !validId(req.params.id) ||
      !Array.isArray(city_ids) ||
      !city_ids.every(validId) ||
      new Set(city_ids.map(String)).size !== city_ids.length
    ) {
      res.status(400).json({
        error: "振分データが不正です。",
      });
      return;
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      await client.query(`
        LOCK TABLE master.sales_areas
        IN SHARE ROW EXCLUSIVE MODE
      `);

      await client.query(`
        LOCK TABLE master.cities
        IN SHARE ROW EXCLUSIVE MODE
      `);

      const areaResult = await client.query(
        `SELECT
           id,
           prefecture_code,
           name,
           enabled
         FROM master.sales_areas
         WHERE id = $1
         FOR UPDATE`,
        [req.params.id]
      );

      if (!areaResult.rowCount) {
        await client.query("ROLLBACK");

        res.status(404).json({
          error: "営業エリアが見つかりません。",
        });
        return;
      }

      const area = areaResult.rows[0];

      if (area.enabled !== true) {
        await client.query("ROLLBACK");

        res.status(400).json({
          error: "無効な営業エリアには振分できません。",
        });
        return;
      }

      // 選択された市区町村の確認
      const cityResult = await client.query(
        `SELECT
           c.id,
           c.prefecture_code,
           c.sales_area_id,
           c.enabled,
           c.city_code,
           c.base_city_code,
           EXISTS (
             SELECT 1
             FROM master.cities child
             WHERE child.base_city_code = c.base_city_code
               AND child.city_code <> child.base_city_code
           ) AS has_children
         FROM master.cities c
         WHERE c.id = ANY($1::bigint[])`,
        [city_ids]
      );

      if (cityResult.rows.length !== city_ids.length) {
        await client.query("ROLLBACK");

        res.status(400).json({
          error: "存在しない市区町村が指定されています。",
        });
        return;
      }

      for (const city of cityResult.rows) {
        if (
          city.prefecture_code !== area.prefecture_code
        ) {
          await client.query("ROLLBACK");

          res.status(400).json({
            error: "異なる都道府県の市区町村は振分できません。",
          });
          return;
        }

        if (
          city.city_code === city.base_city_code &&
          city.has_children
        ) {
          await client.query("ROLLBACK");

          res.status(400).json({
            error: "分割元の市区町村は振分できません。",
          });
          return;
        }

        if (
          city.sales_area_id !== null &&
          String(city.sales_area_id) !== String(area.id)
        ) {
          await client.query("ROLLBACK");

          res.status(409).json({
            error: "他の営業エリアに振分済みの市区町村があります。",
          });
          return;
        }

        if (
          city.enabled !== true &&
          city.sales_area_id === null
        ) {
          await client.query("ROLLBACK");

          res.status(400).json({
            error: "無効な市区町村は振分できません。",
          });
          return;
        }
      }

      // チェックを解除した市区町村を未振分に戻す
      const removed = await client.query(
        `UPDATE master.cities
         SET sales_area_id = NULL,
             updated_at = NOW()
         WHERE sales_area_id = $1
           AND NOT (id = ANY($2::bigint[]))
         RETURNING id`,
        [
          area.id,
          city_ids,
        ]
      );

      const removedIds = removed.rows.map(
        (row) => row.id
      );

      // 解除された市区町村の会社も未振分に戻す
      if (removedIds.length > 0) {
        await client.query(
          `UPDATE customer.companies
           SET sales_area_id = NULL,
               sales_area_name = NULL,
               updated_at = NOW()
           WHERE city_id = ANY($1::bigint[])`,
          [removedIds]
        );
      }

      // チェックされた市区町村を振分
      await client.query(
        `UPDATE master.cities
         SET sales_area_id = $1,
             updated_at = NOW()
         WHERE id = ANY($2::bigint[])
           AND sales_area_id IS DISTINCT FROM $1`,
        [
          area.id,
          city_ids,
        ]
      );

      // 所属する会社の営業エリアを反映
      await client.query(
        `UPDATE customer.companies
         SET sales_area_id = $1,
             sales_area_name = $2,
             updated_at = NOW()
         WHERE city_id = ANY($3::bigint[])
           AND (
             sales_area_id IS DISTINCT FROM $1
             OR sales_area_name IS DISTINCT FROM $2
           )`,
        [
          area.id,
          area.name,
          city_ids,
        ]
      );

      await client.query("COMMIT");

      res.json({
        success: true,
        sales_area_id: area.id,
        assigned_count: city_ids.length,
        removed_count: removedIds.length,
      });
    } catch (error) {
      await client.query("ROLLBACK");

      console.error("市区町村一括振分エラー:", error);

      res.status(500).json({
        error: "市区町村の振分を更新できませんでした。",
      });
    } finally {
      client.release();
    }
  }
);

// 営業エリアを削除
router.delete(
  "/areas/:id",
  async (req: Request, res: Response) => {
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      await client.query(`
        LOCK TABLE master.sales_areas
        IN SHARE ROW EXCLUSIVE MODE
      `);

      await client.query(`
        LOCK TABLE master.cities
        IN SHARE ROW EXCLUSIVE MODE
      `);

      const areaResult = await client.query(
        `SELECT id
         FROM master.sales_areas
         WHERE id = $1
         FOR UPDATE`,
        [req.params.id]
      );

      if (!areaResult.rowCount) {
        await client.query("ROLLBACK");

        res.status(404).json({
          error: "営業エリアが見つかりません。",
        });
        return;
      }

      // 所属する会社を未振分に戻す
      const companies = await client.query(
        `UPDATE customer.companies
         SET sales_area_id = NULL,
             sales_area_name = NULL,
             updated_at = NOW()
         WHERE sales_area_id = $1
            OR city_id IN (
              SELECT id
              FROM master.cities
              WHERE sales_area_id = $1
            )`,
        [req.params.id]
      );

      // 所属する市区町村を未振分に戻す
      const cities = await client.query(
        `UPDATE master.cities
         SET sales_area_id = NULL,
             updated_at = NOW()
         WHERE sales_area_id = $1`,
        [req.params.id]
      );

      // 営業エリアを削除
      await client.query(
        `DELETE FROM master.sales_areas
         WHERE id = $1`,
        [req.params.id]
      );

      await client.query("COMMIT");

      res.json({
        success: true,
        city_count: cities.rowCount ?? 0,
        company_count: companies.rowCount ?? 0,
      });
    } catch (error) {
      await client.query("ROLLBACK");

      console.error("営業エリア削除エラー:", error);

      res.status(500).json({
        error: "営業エリアを削除できませんでした。",
      });
    } finally {
      client.release();
    }
  }
);

// 市区町村の有効・無効を切り替え
router.patch(
  "/cities/:id/enabled",
  async (req: Request, res: Response) => {
    if (typeof req.body.enabled !== "boolean") {
      res.status(400).json({
        error: "市区町村の状態が不正です。",
      });
      return;
    }

    try {
      const result = await pool.query(
        `UPDATE master.cities c
         SET enabled = $1,
             updated_at = NOW()
         WHERE c.id = $2
           AND NOT (
             c.city_code = c.base_city_code
             AND EXISTS (
               SELECT 1
               FROM master.cities child
               WHERE child.base_city_code = c.base_city_code
                 AND child.city_code <> child.base_city_code
             )
           )
         RETURNING id, enabled`,
        [
          req.body.enabled,
          req.params.id,
        ]
      );

      if (!result.rowCount) {
        res.status(400).json({
          error: "対象が存在しないか、分割元の市区町村です。",
        });
        return;
      }

      res.json({
        city: result.rows[0],
      });
    } catch (error) {
      console.error("市区町村状態更新エラー:", error);

      res.status(500).json({
        error: "市区町村の状態を更新できませんでした。",
      });
    }
  }
);

// 独自地区を新規登録
router.post(
  "/cities/:id/children",
  async (req: Request, res: Response) => {
    const name =
      typeof req.body.name === "string"
        ? req.body.name.trim()
        : "";

    if (!name) {
      res.status(400).json({
        error: "地区名を指定してください。",
      });
      return;
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      await client.query(`
        LOCK TABLE master.sales_areas
        IN SHARE ROW EXCLUSIVE MODE
      `);

      await client.query(`
        LOCK TABLE master.cities
        IN SHARE ROW EXCLUSIVE MODE
      `);

      // 分割元の市区町村を取得
      const parentResult = await client.query(
        `SELECT
           id,
           prefecture_code,
           base_city_code,
           city_code,
           name
         FROM master.cities
         WHERE id = $1
         FOR UPDATE`,
        [req.params.id]
      );

      if (!parentResult.rowCount) {
        await client.query("ROLLBACK");

        res.status(404).json({
          error: "元の市区町村が見つかりません。",
        });
        return;
      }

      const parent = parentResult.rows[0];

      if (
        parent.city_code !== parent.base_city_code ||
        !/^[0-9]{5}$/.test(parent.city_code)
      ) {
        await client.query("ROLLBACK");

        res.status(400).json({
          error: "独自地区をさらに分割することはできません。",
        });
        return;
      }

      // 地区名の重複確認
      const duplicate = await client.query(
        `SELECT id
         FROM master.cities
         WHERE base_city_code = $1
           AND name = $2`,
        [
          parent.base_city_code,
          name,
        ]
      );

      if (duplicate.rowCount) {
        await client.query("ROLLBACK");

        res.status(409).json({
          error: "同じ地区名が既に登録されています。",
        });
        return;
      }

      // 現在の最大サブコードを取得
      const codeResult = await client.query(
        `SELECT COALESCE(
           MAX(RIGHT(city_code, 2)::integer),
           0
         ) AS max_code
         FROM master.cities
         WHERE base_city_code = $1
           AND LENGTH(city_code) = 7`,
        [parent.base_city_code]
      );

      const nextCode =
        Number(codeResult.rows[0].max_code) + 1;

      if (nextCode > 99) {
        await client.query("ROLLBACK");

        res.status(400).json({
          error: "独自地区の登録上限に達しています。",
        });
        return;
      }

      const cityCode =
        parent.base_city_code +
        String(nextCode).padStart(2, "0");

      // 新しい内部IDを取得
      const idResult = await client.query(`
        SELECT COALESCE(MAX(id), 0) + 1 AS next_id
        FROM master.cities
      `);

      const nextId = idResult.rows[0].next_id;

      // 独自地区を未振分で登録
      const childResult = await client.query(
        `INSERT INTO master.cities (
           id,
           prefecture_code,
           base_city_code,
           city_code,
           name,
           sales_area_id,
           enabled,
           created_at,
           updated_at
         )
         VALUES (
           $1,
           $2,
           $3,
           $4,
           $5,
           NULL,
           true,
           NOW(),
           NOW()
         )
         RETURNING
           id,
           prefecture_code,
           base_city_code,
           city_code,
           name,
           sales_area_id,
           enabled`,
        [
          nextId,
          parent.prefecture_code,
          parent.base_city_code,
          cityCode,
          name,
        ]
      );

      // 分割元は選択対象外とする
      await client.query(
        `UPDATE master.cities
         SET enabled = false,
             sales_area_id = NULL,
             updated_at = NOW()
         WHERE id = $1`,
        [parent.id]
      );

      // 分割元に所属する会社は地区選択待ちとする
      await client.query(
        `UPDATE customer.companies
         SET sales_area_id = NULL,
             sales_area_name = NULL,
             updated_at = NOW()
         WHERE city_id = $1
           AND (
             sales_area_id IS NOT NULL
             OR sales_area_name IS NOT NULL
           )`,
        [parent.id]
      );

      await client.query("COMMIT");

      res.status(201).json({
        city: childResult.rows[0],
      });
    } catch (error) {
      await client.query("ROLLBACK");

      console.error("独自地区登録エラー:", error);

      res.status(500).json({
        error: "独自地区を登録できませんでした。",
      });
    } finally {
      client.release();
    }
  }
);

// 市区町村が会社で使用されている件数を取得
router.get(
  "/cities/:id/usage",
  async (req: Request, res: Response) => {
    try {
      const cityResult = await pool.query(
        `SELECT id
         FROM master.cities
         WHERE id = $1`,
        [req.params.id]
      );

      if (!cityResult.rowCount) {
        res.status(404).json({
          error: "市区町村が見つかりません。",
        });
        return;
      }

      const usageResult = await pool.query(
        `SELECT COUNT(*)::integer AS usage_count
         FROM customer.companies
         WHERE city_id = $1`,
        [req.params.id]
      );

      res.json({
        usage_count: usageResult.rows[0].usage_count,
      });
    } catch (error) {
      console.error("市区町村使用件数取得エラー:", error);

      res.status(500).json({
        error: "市区町村の使用件数を取得できませんでした。",
      });
    }
  }
);

// 独自地区を削除
router.delete(
  "/cities/:id",
  async (req: Request, res: Response) => {
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      await client.query(`
        LOCK TABLE master.sales_areas
        IN SHARE ROW EXCLUSIVE MODE
      `);

      await client.query(`
        LOCK TABLE master.cities
        IN SHARE ROW EXCLUSIVE MODE
      `);

      const cityResult = await client.query(
        `SELECT
           id,
           prefecture_code,
           base_city_code,
           city_code,
           name
         FROM master.cities
         WHERE id = $1
         FOR UPDATE`,
        [req.params.id]
      );

      if (!cityResult.rowCount) {
        await client.query("ROLLBACK");

        res.status(404).json({
          error: "地区が見つかりません。",
        });
        return;
      }

      const city = cityResult.rows[0];

      // 正式な市区町村は削除禁止
      if (
        city.city_code === city.base_city_code ||
        !/^[0-9]{7}$/.test(city.city_code)
      ) {
        await client.query("ROLLBACK");

        res.status(400).json({
          error: "正式な市区町村は削除できません。",
        });
        return;
      }

      // 元の市区町村を取得
      const parentResult = await client.query(
        `SELECT id, name
         FROM master.cities
         WHERE prefecture_code = $1
           AND base_city_code = $2
           AND city_code = base_city_code
         FOR UPDATE`,
        [
          city.prefecture_code,
          city.base_city_code,
        ]
      );

      if (!parentResult.rowCount) {
        await client.query("ROLLBACK");

        res.status(409).json({
          error: "元の市区町村が見つかりません。",
        });
        return;
      }

      const parent = parentResult.rows[0];

      // 所属する会社を元の市区町村に戻す
      // 個別担当者のuser_idは変更しない
      const companies = await client.query(
        `UPDATE customer.companies
         SET city_id = $1,
             chiku_name = $2,
             sales_area_id = NULL,
             sales_area_name = NULL,
             updated_at = NOW()
         WHERE city_id = $3`,
        [
          parent.id,
          parent.name,
          city.id,
        ]
      );

      // 独自地区を削除
      await client.query(
        `DELETE FROM master.cities
         WHERE id = $1`,
        [city.id]
      );

      // 残っている独自地区を確認
      const remainingChildren = await client.query(
        `SELECT COUNT(*)::integer AS child_count
         FROM master.cities
         WHERE base_city_code = $1
           AND city_code <> base_city_code`,
        [city.base_city_code]
      );

      // 最後の独自地区を削除した場合
      // 元の市区町村を未振分・選択可能に戻す
      if (
        remainingChildren.rows[0].child_count === 0
      ) {
        await client.query(
          `UPDATE master.cities
           SET enabled = true,
               sales_area_id = NULL,
               updated_at = NOW()
           WHERE id = $1`,
          [parent.id]
        );
      }

      await client.query("COMMIT");

      res.json({
        success: true,
        parent_city_id: parent.id,
        company_count: companies.rowCount ?? 0,
        remaining_child_count:
          remainingChildren.rows[0].child_count,
      });
    } catch (error) {
      await client.query("ROLLBACK");

      console.error("独自地区削除エラー:", error);

      res.status(500).json({
        error: "独自地区を削除できませんでした。",
      });
    } finally {
      client.release();
    }
  }
);

// 都道府県の表示・並び順を更新
router.patch(
  "/prefectures/settings",
  async (req: Request, res: Response) => {
    const { settings } = req.body ?? {};

    if (!Array.isArray(settings)) {
      res.status(400).json({
        error: "都道府県設定が不正です。",
      });
      return;
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      for (const item of settings) {
        await client.query(
          `UPDATE master.prefectures
           SET visible = $1,
               sort_order = $2,
               updated_at = NOW()
           WHERE code = $3`,
          [
            Boolean(item.visible),
            item.sort_order,
            item.code,
          ]
        );
      }

      await client.query("COMMIT");

      res.json({
        success: true,
      });
    } catch (error) {
      await client.query("ROLLBACK");

      console.error("都道府県設定更新エラー:", error);

      res.status(500).json({
        error: "都道府県設定を更新できませんでした。",
      });
    } finally {
      client.release();
    }
  }
);

export default router;
