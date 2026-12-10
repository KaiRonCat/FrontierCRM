import {
  Router,
  type Request,
  type Response,
} from "express";

import { pool } from "./postgres-conn.js";
import { requireAuth } from "./admin-auth.js";

const router = Router();

router.use(requireAuth);

// ========================================
// 共通処理
// ========================================

function validId(value: unknown): boolean {
  if (
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    return false;
  }

  if (
    typeof value === "number" &&
    !Number.isSafeInteger(value)
  ) {
    return false;
  }

  const id = String(value);

  return (
    /^[1-9]\d{0,18}$/.test(id) &&
    BigInt(id) <=
      BigInt("9223372036854775807")
  );
}

function validDate(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(
    `${value}T00:00:00Z`
  );

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function textValue(value: unknown): string {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function readVisitData(body: unknown) {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return null;
  }

  const data =
    body as Record<string, unknown>;

  if (
    !validDate(data.date) ||
    !validId(data.user_id)
  ) {
    return null;
  }

  for (const field of [
    "title",
    "category",
    "content",
  ]) {
    if (
      data[field] !== undefined &&
      data[field] !== null &&
      typeof data[field] !== "string"
    ) {
      return null;
    }
  }

  const title = textValue(data.title);
  const category = textValue(data.category);
  const content = textValue(data.content);

  if (Array.from(title).length > 255) {
    return null;
  }

  return {
    date: `${data.date}T00:00:00+09:00`,
    title,
    category,
    content,
    user_id: String(data.user_id),

    // タイトルの有無で履歴区分を判定
    history_type:
      title !== ""
        ? "customer"
        : "sales",
  };
}

// ========================================
// カテゴリー候補・担当者一覧
// ========================================

router.get(
  "/options",
  async (_req: Request, res: Response) => {
    try {
      const [
        categories,
        staff,
      ] = await Promise.all([
        pool.query(`
          SELECT DISTINCT
            TRIM(category) AS category
          FROM customer.visit_history
          WHERE deleted_at IS NULL
            AND NULLIF(
              TRIM(category),
              ''
            ) IS NOT NULL
          ORDER BY category
        `),

        pool.query(`
          SELECT
            id,
            code,
            name,
            name_short,
            enabled,
            is_employee
          FROM employee.users
          WHERE deleted_at IS NULL
            AND is_employee = TRUE
          ORDER BY
            code NULLS LAST,
            name,
            id
        `),
      ]);

      res.json({
        categories: categories.rows.map(
          (row) => row.category
        ),

        staff: staff.rows,

        currentUserId: String(
          res.locals.userId
        ),
      });

    } catch (error) {
      console.error(
        "Visit options error:",
        error
      );

      res.status(500).json({
        error:
          "訪問履歴の選択肢を取得できませんでした。",
      });
    }
  }
);

// ========================================
// 全会社の履歴・対応一覧取得
// ========================================

router.get(
  "/list",
  async (req: Request, res: Response) => {
    const start = req.query.start;
    const end = req.query.end;

    if (
      !validDate(start) ||
      !validDate(end) ||
      start > end
    ) {
      res.status(400).json({
        error: "検索期間が正しくありません。",
      });

      return;
    }

    try {
      const [visits, staff] = await Promise.all([
        pool.query(
          `
          SELECT
            v.id,
            v.company_id,
            c.name AS company_name,
            v.date,
            v.title,
            v.content,
            v.category,
            v.history_type,
            v.user_id,
            u.branch,

            COALESCE(
              NULLIF(TRIM(u.name_short), ''),
              NULLIF(TRIM(v.user_name), ''),
              u.name
            ) AS user_name

          FROM customer.visit_history v

          INNER JOIN customer.companies c
            ON c.id = v.company_id
            AND c.deleted_at IS NULL

          LEFT JOIN employee.users u
            ON u.id = v.user_id

          WHERE v.deleted_at IS NULL
            AND v.date >=
              ($1::date::timestamp AT TIME ZONE 'Asia/Tokyo')
            AND v.date <
              (($2::date + 1)::timestamp AT TIME ZONE 'Asia/Tokyo')

          ORDER BY
            v.date DESC,
            v.id DESC
          `,
          [start, end]
        ),

        pool.query(`
          SELECT
            id,
            code,
            name,
            name_short,
            branch
          FROM employee.users
          WHERE deleted_at IS NULL
            AND is_employee = TRUE
          ORDER BY
            code NULLS LAST,
            name,
            id
        `),
      ]);

      res.json({
        visits: visits.rows,
        staff: staff.rows,
        currentUserId: String(res.locals.userId),
      });

    } catch (error) {
      console.error(
        "Visit history list error:",
        error
      );

      res.status(500).json({
        error: "履歴・対応一覧を取得できませんでした。",
      });
    }
  }
);

// ========================================
// 会社別訪問履歴取得
// ========================================

router.get(
  "/:companyId",
  async (req: Request, res: Response) => {
    const companyId =
      String(req.params.companyId);

    if (!validId(companyId)) {
      res.status(400).json({
        error: "会社IDが正しくありません。",
      });

      return;
    }

    try {
      const result = await pool.query(
        `
        SELECT
          v.*,

          COALESCE(
            NULLIF(TRIM(u.name_short), ''),
            NULLIF(TRIM(v.user_name), ''),
            u.name
          ) AS user_name

        FROM customer.visit_history v

        INNER JOIN customer.companies c
          ON c.id = v.company_id
          AND c.deleted_at IS NULL

        LEFT JOIN employee.users u
          ON u.id = v.user_id

        WHERE v.company_id = $1
          AND v.deleted_at IS NULL

        ORDER BY
          v.date DESC NULLS LAST,
          v.id DESC
        `,
        [companyId]
      );

      res.json({
        visits: result.rows,
      });

    } catch (error) {
      console.error(
        "Visit history load error:",
        error
      );

      res.status(500).json({
        error:
          "訪問履歴を取得できませんでした。",
      });
    }
  }
);

// ========================================
// 訪問履歴の新規登録
// ========================================

router.post(
  "/:companyId",
  async (req: Request, res: Response) => {
    const companyId =
      String(req.params.companyId);

    const data = readVisitData(req.body);

    if (!validId(companyId) || !data) {
      res.status(400).json({
        error:
          "訪問履歴の入力内容を確認してください。",
      });

      return;
    }

    const currentUserId =
      res.locals.userId;

    if (!validId(currentUserId)) {
      res.status(403).json({
        error:
          "ログインユーザーを確認できません。",
      });

      return;
    }

    try {
      const result = await pool.query(
        `
        INSERT INTO customer.visit_history (
          company_id,
          history_type,
          date,
          title,
          category,
          content,
          user_id,
          user_name,
          created_at,
          updated_at,
          updated_by
        )

        SELECT
          c.id,
          $2,
          $3::timestamptz,
          $4,
          $5,
          $6,
          u.id,

          COALESCE(
            NULLIF(TRIM(u.name_short), ''),
            u.name
          ),

          NOW(),
          NOW(),
          $8

        FROM customer.companies c

        CROSS JOIN employee.users u

        WHERE c.id = $1
          AND c.deleted_at IS NULL

          AND u.id = $7
          AND u.deleted_at IS NULL
          AND u.is_employee = TRUE

        RETURNING *
        `,
        [
          companyId,
          data.history_type,
          data.date,
          data.title,
          data.category,
          data.content,
          data.user_id,
          currentUserId,
        ]
      );

      if (result.rows.length === 0) {
        res.status(400).json({
          error:
            "会社または担当者が見つかりません。",
        });

        return;
      }

      res.status(201).json({
        success: true,
        visit: result.rows[0],
      });

    } catch (error) {
      console.error(
        "Visit history create error:",
        error
      );

      res.status(500).json({
        error:
          "訪問履歴を登録できませんでした。",
      });
    }
  }
);

// ========================================
// 訪問履歴の更新
// ========================================

router.patch(
  "/:companyId/:visitId",
  async (req: Request, res: Response) => {
    const companyId =
      String(req.params.companyId);

    const visitId =
      String(req.params.visitId);

    const data = readVisitData(req.body);

    if (
      !validId(companyId) ||
      !validId(visitId) ||
      !data
    ) {
      res.status(400).json({
        error:
          "訪問履歴の入力内容を確認してください。",
      });

      return;
    }

    const currentUserId =
      res.locals.userId;

    if (!validId(currentUserId)) {
      res.status(403).json({
        error:
          "ログインユーザーを確認できません。",
      });

      return;
    }

    try {
      const result = await pool.query(
        `
        UPDATE customer.visit_history v

        SET
          history_type = $3,
          date = $4::timestamptz,
          title = $5,
          category = $6,
          content = $7,

          user_id = u.id,

          user_name =
            CASE
              WHEN v.user_id = u.id
                THEN COALESCE(
                  NULLIF(TRIM(v.user_name), ''),
                  NULLIF(TRIM(u.name_short), ''),
                  u.name
                )
              ELSE COALESCE(
                NULLIF(TRIM(u.name_short), ''),
                u.name
              )
            END,

          updated_at = NOW(),
          updated_by = $9

        FROM employee.users u,
             customer.companies c

        WHERE v.id = $2
          AND v.company_id = $1
          AND v.deleted_at IS NULL

          AND c.id = v.company_id
          AND c.deleted_at IS NULL

          AND u.id = $8

          AND (
            u.id = v.user_id
            OR (
              u.deleted_at IS NULL
              AND u.is_employee = TRUE
            )
          )

        RETURNING v.*
        `,
        [
          companyId,
          visitId,
          data.history_type,
          data.date,
          data.title,
          data.category,
          data.content,
          data.user_id,
          currentUserId,
        ]
      );

      if (result.rows.length === 0) {
        res.status(404).json({
          error:
            "訪問履歴または担当者が見つかりません。",
        });

        return;
      }

      res.json({
        success: true,
        visit: result.rows[0],
      });

    } catch (error) {
      console.error(
        "Visit history update error:",
        error
      );

      res.status(500).json({
        error:
          "訪問履歴を更新できませんでした。",
      });
    }
  }
);

// ========================================
// 訪問履歴の論理削除
// ========================================

router.delete(
  "/:companyId/:visitId",
  async (req: Request, res: Response) => {
    const companyId =
      String(req.params.companyId);

    const visitId =
      String(req.params.visitId);

    if (
      !validId(companyId) ||
      !validId(visitId)
    ) {
      res.status(400).json({
        error:
          "訪問履歴IDが正しくありません。",
      });

      return;
    }

    const currentUserId =
      res.locals.userId;

    if (!validId(currentUserId)) {
      res.status(403).json({
        error:
          "ログインユーザーを確認できません。",
      });

      return;
    }

    try {
      const result = await pool.query(
        `
        UPDATE customer.visit_history v

        SET
          deleted_at = NOW(),
          deleted_by = $3,
          updated_at = NOW(),
          updated_by = $3

        FROM customer.companies c

        WHERE v.id = $2
          AND v.company_id = $1
          AND v.deleted_at IS NULL

          AND c.id = v.company_id
          AND c.deleted_at IS NULL

        RETURNING v.id
        `,
        [
          companyId,
          visitId,
          currentUserId,
        ]
      );

      if (result.rows.length === 0) {
        res.status(404).json({
          error:
            "訪問履歴が見つからないか、既に削除されています。",
        });

        return;
      }

      res.json({
        success: true,
        visitId: String(
          result.rows[0].id
        ),
      });

    } catch (error) {
      console.error(
        "Visit history delete error:",
        error
      );

      res.status(500).json({
        error:
          "訪問履歴を削除できませんでした。",
      });
    }
  }
);

export default router;
