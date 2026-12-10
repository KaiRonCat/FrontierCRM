import { Router, type Request, type Response } from "express";
import { pool } from "./postgres-conn.js";
import { requireAuth } from "./admin-auth.js";

const router = Router();

// ========================================
// 検索用マスター取得共通処理
// ========================================

async function loadSearchMasters() {
  const [
    software,
    prefectures,
    areas,
    searchAreas,
    cities,
    staff,
    positions,
    groups,
    ranks,
  ] = await Promise.all([
    pool.query(`
      SELECT *
      FROM master.software
      WHERE deleted_at IS NULL
      ORDER BY sort_no, id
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
        name,
        enabled,
        user_id,
        sort_no AS sort_order
      FROM master.sales_areas
      ORDER BY prefecture_code, sort_no, id
    `),

    // 会社検索専用の営業エリア文字列一覧
    pool.query(`
      SELECT DISTINCT
        TRIM(pref_code) AS prefecture_code,
        TRIM(sales_area_name) AS name
      FROM customer.companies
      WHERE deleted_at IS NULL
        AND NULLIF(TRIM(sales_area_name), '') IS NOT NULL
      ORDER BY prefecture_code, name
    `),

    pool.query(`
      SELECT
        c.id,
        p.id AS parent_id,
        c.city_code,
        c.prefecture_code,
        c.base_city_code,
        c.name,
        c.sales_area_id,
        c.enabled
      FROM master.cities c
      LEFT JOIN master.cities p
        ON p.prefecture_code = c.prefecture_code
        AND p.city_code = c.base_city_code
        AND c.city_code <> c.base_city_code
      ORDER BY
        c.prefecture_code,
        c.city_code,
        c.id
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
      ORDER BY code NULLS LAST, name, id
    `),

    pool.query(`
      SELECT DISTINCT
        TRIM(rep_position) AS value
      FROM customer.companies
      WHERE deleted_at IS NULL
        AND NULLIF(TRIM(rep_position), '') IS NOT NULL
      ORDER BY value
    `),

    pool.query(`
      SELECT DISTINCT
        TRIM(group_name) AS value
      FROM customer.companies
      WHERE deleted_at IS NULL
        AND NULLIF(TRIM(group_name), '') IS NOT NULL
      ORDER BY value
    `),

    pool.query(`
      SELECT DISTINCT
        TRIM(rank) AS value
      FROM customer.companies
      WHERE deleted_at IS NULL
        AND NULLIF(TRIM(rank), '') IS NOT NULL
      ORDER BY value
    `),
  ]);

  // 半角文字を全角文字へ変換
  function toFullWidth(value: string): string {
    return value
      .normalize("NFKC")
      .replace(
        /[!-~]/g,
        (character) =>
          String.fromCharCode(
            character.charCodeAt(0) + 0xFEE0
          )
      )
      .replace(/ /g, "　");
  }

  // 選択肢の重複除去・並び替え
  function createOptions(
    rows: { value: string }[],
    fullWidth = false
  ): string[] {
    return [
      ...new Set(
        rows
          .map((row) => {
            const value =
              String(row.value ?? "").trim();

            return fullWidth
              ? toFullWidth(value)
              : value;
          })
          .filter(Boolean)
      ),
    ].sort(
      (a, b) => a.localeCompare(b, "ja")
    );
  }

  return {
    software: software.rows,
    prefectures: prefectures.rows,
    areas: areas.rows,
    searchAreas: searchAreas.rows,
    cities: cities.rows,
    staff: staff.rows,

    companyOptions: {
      rep_position: createOptions(
        positions.rows
      ),

      group_name: createOptions(
        groups.rows
      ),

      rank: createOptions(
        ranks.rows,
        true
      ),
    },
  };
}

// ========================================
// 会社一覧・検索用マスター
// ========================================

router.get(
  "/",
  requireAuth,
  async (_req: Request, res: Response) => {
    try {
      const [
        companies,
        masters,
      ] = await Promise.all([
        pool.query(`
          SELECT *
          FROM customer.companies
          WHERE deleted_at IS NULL
          ORDER BY name
        `),

        loadSearchMasters(),
      ]);

      res.json({
        companies: companies.rows,
        ...masters,
      });
    } catch (error) {
      console.error(
        "Company list error:",
        error
      );

      res.status(500).json({
        error: "Failed to retrieve companies.",
      });
    }
  }
);

// ========================================
// 検索用マスターのみ取得
// ========================================

router.get(
  "/search-masters",
  requireAuth,
  async (_req: Request, res: Response) => {
    try {
      const masters =
        await loadSearchMasters();

      res.json(masters);
    } catch (error) {
      console.error(
        "Company search masters load error:",
        error
      );

      res.status(500).json({
        error: "検索用マスターを取得できませんでした。",
      });
    }
  }
);

// ========================================
// ユーザー別会社検索設定取得
// ========================================

router.get(
  "/search-settings",
  requireAuth,
  async (_req: Request, res: Response) => {
    try {
      const result = await pool.query(
        `
        SELECT last_filters -> 'company_search' AS settings
        FROM employee.user_settings
        WHERE user_id = $1
        `,
        [res.locals.userId]
      );

      res.json({
        settings:
          result.rows[0]?.settings ?? {},
      });
    } catch (error) {
      console.error(
        "Company search settings load error:",
        error
      );

      res.status(500).json({
        error: "会社検索設定を取得できませんでした。",
      });
    }
  }
);

// ========================================
// ユーザー別会社検索設定保存
// ========================================

router.put(
  "/search-settings",
  requireAuth,
  async (req: Request, res: Response) => {
    const { settings } = req.body ?? {};

    if (
      !settings ||
      typeof settings !== "object" ||
      Array.isArray(settings)
    ) {
      res.status(400).json({
        error: "会社検索設定が不正です。",
      });

      return;
    }

    try {
      // 検索対象の検証
      const searchMode =
        settings.search_mode === "phone" ||
        settings.search_mode === "representative" ||
        settings.search_mode === "note"
          ? settings.search_mode
          : "name";

      // 保存用検索設定
      const normalizedSettings = {
        keyword:
          typeof settings.keyword === "string"
            ? settings.keyword
            : "",

        search_mode: searchMode,

        pref_code:
          typeof settings.pref_code === "string"
            ? settings.pref_code
            : "",

        // 営業エリアは文字列で保存
        sales_area_name:
          typeof settings.sales_area_name === "string"
            ? settings.sales_area_name
            : "",

        chiku_name:
          typeof settings.chiku_name === "string"
            ? settings.chiku_name
            : "",

        address:
          typeof settings.address === "string"
            ? settings.address
            : "",

        rank:
          typeof settings.rank === "string"
            ? settings.rank
            : "",

        software_id:
          typeof settings.software_id === "string"
            ? settings.software_id
            : "",

        b_software_id:
          typeof settings.b_software_id === "string"
            ? settings.b_software_id
            : "",

        contract_end_month:
          typeof settings.contract_end_month === "string" &&
          /^\d{4}-(0[1-9]|1[0-2])$/.test(
            settings.contract_end_month
          )
            ? settings.contract_end_month
            : "",

        // ランク「✕」の除外
        exclude_rank_x:
          settings.exclude_rank_x !== false,

        // 整備ソフト「※」の除外
        exclude_software_mark:
          settings.exclude_software_mark !== false,

        // 対外の除外
        exclude_external:
          settings.exclude_external !== false,

        // 閉鎖の除外
        exclude_closed:
          settings.exclude_closed !== false,

        // 高齢の除外
        exclude_elderly:
          settings.exclude_elderly !== false,

        pinned: settings.pinned === true,
      };

      await pool.query(
        `
        INSERT INTO employee.user_settings AS current_settings (
          user_id,
          layout_json,
          last_filters,
          last_tabs,
          updated_at
        )
        VALUES (
          $1,
          '{}'::jsonb,
          jsonb_build_object(
            'company_search',
            $2::jsonb
          ),
          '{}'::jsonb,
          CURRENT_TIMESTAMP
        )
        ON CONFLICT (user_id)
        DO UPDATE SET
          last_filters =
            COALESCE(
              current_settings.last_filters,
              '{}'::jsonb
            )
            || jsonb_build_object(
              'company_search',
              $2::jsonb
            ),
          updated_at = CURRENT_TIMESTAMP
        `,
        [
          res.locals.userId,
          JSON.stringify(normalizedSettings),
        ]
      );

      res.json({
        success: true,
      });
    } catch (error) {
      console.error(
        "Company search settings save error:",
        error
      );

      res.status(500).json({
        error: "会社検索設定を保存できませんでした。",
      });
    }
  }
);

// ========================================
// ユーザー別会社一覧表示設定取得
// ========================================

router.get(
  "/layout-settings",
  requireAuth,
  async (_req: Request, res: Response) => {
    try {
      const result = await pool.query(
        `
        SELECT layout_json -> 'company_search' AS settings
        FROM employee.user_settings
        WHERE user_id = $1
        `,
        [res.locals.userId]
      );

      res.json({
        settings:
          result.rows[0]?.settings ?? {},
      });
    } catch (error) {
      console.error(
        "Company layout settings load error:",
        error
      );

      res.status(500).json({
        error: "会社一覧表示設定を取得できませんでした。",
      });
    }
  }
);

// ========================================
// ユーザー別会社一覧表示設定保存
// ========================================

router.put(
  "/layout-settings",
  requireAuth,
  async (req: Request, res: Response) => {
    const { settings } = req.body ?? {};

    if (
      !settings ||
      typeof settings !== "object" ||
      Array.isArray(settings) ||
      !Array.isArray(settings.columns)
    ) {
      res.status(400).json({
        error: "会社一覧表示設定が不正です。",
      });

      return;
    }

    try {
      // 保存用の列設定
      const columns: {
        key: string;
        label: string;
        visible: boolean;
        width?: number;
      }[] = [];

      const usedKeys =
        new Set<string>();

      // 列設定の検証
      for (const item of settings.columns) {
        if (
          !item ||
          typeof item !== "object" ||
          typeof item.key !== "string" ||
          !item.key.trim()
        ) {
          continue;
        }

        const key = item.key.trim();

        // 重複項目を除外
        if (usedKeys.has(key)) {
          continue;
        }

        const column: {
          key: string;
          label: string;
          visible: boolean;
          width?: number;
        } = {
          key,

          label:
            typeof item.label === "string"
              ? item.label.trim().slice(0, 50)
              : "",

          visible:
            item.visible !== false,
        };

        // 列幅の検証
        if (
          typeof item.width === "number" &&
          Number.isFinite(item.width)
        ) {
          column.width = Math.min(
            2000,
            Math.max(
              40,
              Math.round(item.width)
            )
          );
        }

        columns.push(column);
        usedKeys.add(key);
      }

      // 有効な列設定がない場合
      if (columns.length === 0) {
        res.status(400).json({
          error: "有効な列設定がありません。",
        });

        return;
      }

      // 最低1項目は表示する
      if (
        !columns.some(
          (column) => column.visible
        )
      ) {
        const firstColumn =
          columns[0];

        if (firstColumn) {
          firstColumn.visible = true;
        }
      }

      // ページ表示件数の検証
      const pageSize =
        typeof settings.page_size === "number" &&
        Number.isSafeInteger(settings.page_size) &&
        settings.page_size >= 1
          ? settings.page_size
          : 50;

      // 並び替え対象列の検証
      const requestedSortKey =
        typeof settings.sort_key === "string"
          ? settings.sort_key.trim()
          : "";

      const sortKey =
        usedKeys.has(requestedSortKey)
          ? requestedSortKey
          : "";

      // 並び替え方向の検証
      const sortDirection =
        sortKey !== "" &&
        settings.sort_direction === "desc"
          ? "desc"
          : "asc";

      // 一覧表示設定をまとめて保存
      const normalizedSettings = {
        columns,
        page_size: pageSize,
        sort_key: sortKey,
        sort_direction: sortDirection,
      };

      await pool.query(
        `
        INSERT INTO employee.user_settings AS current_settings (
          user_id,
          layout_json,
          last_filters,
          last_tabs,
          updated_at
        )
        VALUES (
          $1,
          jsonb_build_object(
            'company_search',
            $2::jsonb
          ),
          '{}'::jsonb,
          '{}'::jsonb,
          CURRENT_TIMESTAMP
        )
        ON CONFLICT (user_id)
        DO UPDATE SET
          layout_json =
            COALESCE(
              current_settings.layout_json,
              '{}'::jsonb
            )
            || jsonb_build_object(
              'company_search',
              $2::jsonb
            ),
          updated_at = CURRENT_TIMESTAMP
        `,
        [
          res.locals.userId,
          JSON.stringify(normalizedSettings),
        ]
      );

      res.json({
        success: true,
      });
    } catch (error) {
      console.error(
        "Company layout settings save error:",
        error
      );

      res.status(500).json({
        error: "会社一覧表示設定を保存できませんでした。",
      });
    }
  }
);

// ========================================
// 会社詳細関連情報
// ========================================

router.get(
  "/:companyId",
  requireAuth,
  async (req: Request, res: Response) => {
    const companyId =
      req.params.companyId;

    if (
      typeof companyId !== "string" ||
      !/^\d+$/.test(companyId)
    ) {
      res.status(400).json({
        error: "Invalid company ID.",
      });

      return;
    }

    try {
      const [
        company,
        contacts,
        deliveries,
        categories,
        legacy,
        visits,
      ] = await Promise.all([
        pool.query(
          `
          SELECT *
          FROM customer.companies
          WHERE id = $1
            AND deleted_at IS NULL
          `,
          [companyId]
        ),

        pool.query(
          `
          SELECT *
          FROM customer.company_contacts
          WHERE company_id = $1
          ORDER BY id
          `,
          [companyId]
        ),

        pool.query(
          `
          SELECT *
          FROM customer.company_deliveries
          WHERE company_id = $1
            AND deleted_at IS NULL
          ORDER BY id
          `,
          [companyId]
        ),

        pool.query(
          `
          SELECT *
          FROM master.delivery_categories
          WHERE deleted_at IS NULL
          ORDER BY sort_no, id
          `
        ),

        pool.query(
          `
          SELECT *
          FROM customer.company_legacy_data
          WHERE company_id = $1
          ORDER BY id
          `,
          [companyId]
        ),

        pool.query(
          `
          SELECT *
          FROM customer.visit_history
          WHERE company_id = $1
            AND deleted_at IS NULL
          ORDER BY date DESC, id DESC
          `,
          [companyId]
        ),
      ]);

      if (company.rows.length === 0) {
        res.status(404).json({
          error: "Company not found.",
        });

        return;
      }

      res.json({
        company: company.rows[0],
        contacts: contacts.rows,
        deliveries: deliveries.rows,
        deliveryCategories: categories.rows,
        legacyRecords: legacy.rows,
        visits: visits.rows,
      });
    } catch (error) {
      console.error(
        "Company detail error:",
        error
      );

      res.status(500).json({
        error: "Failed to retrieve company details.",
      });
    }
  }
);

// ========================================
// 会社基本情報の更新
// ========================================

router.patch(
  "/:companyId",
  requireAuth,
  async (req: Request, res: Response) => {
    try {
      const companyId =
        String(req.params.companyId);

      if (!/^[0-9]+$/.test(companyId)) {
        res.status(400).json({
          error: "会社IDが正しくありません。",
        });

        return;
      }

      // 文字列項目と最大文字数
      const textFields: Record<string, number> = {
        name: 255,
        kana: 255,
        rep_position: 255,
        rep_name: 255,
        rep_mobile: 50,

        shitei_koujou: 255,
        ninshou_koujou: 255,
        group_name: 255,
        shinkoukai: 255,
        rank: 10,

        postal_code: 20,
        address1: 255,
        address2: 255,
        tel: 50,
        fax: 50,
        denwachou: 255,
        url: 4096,
      };

      // ソフトマスター参照項目
      const idFields = [
        "software_id",
        "b_software_id",
      ];

      const body = req.body;

      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body)
      ) {
        res.status(400).json({
          error: "更新データが正しくありません。",
        });

        return;
      }

      const assignments: string[] = [];
      const values: unknown[] = [];

      // 更新項目の有無
      function hasField(
        field: string
      ): boolean {
        return Object.prototype.hasOwnProperty.call(
          body,
          field
        );
      }

      // 更新項目を追加
      function addField(
        field: string,
        value: unknown
      ): void {
        values.push(value);

        assignments.push(
          `${field} = $${values.length}`
        );
      }

      // 年月形式の検証
      function isValidMonth(
        value: unknown
      ): value is string {
        return (
          typeof value === "string" &&
          /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value)
        );
      }

      // 年月を日本時間の月初日に変換
      function monthToTimestamp(
        value: string | null
      ): string | null {
        return value === null
          ? null
          : `${value}-01T00:00:00+09:00`;
      }

      // ====================================
      // 文字列項目
      // ====================================

      for (const [field, maxLength] of Object.entries(
        textFields
      )) {
        if (!hasField(field)) {
          continue;
        }

        const value = body[field];

        if (
          value !== null &&
          typeof value !== "string"
        ) {
          res.status(400).json({
            error: `${field} の入力値が正しくありません。`,
          });

          return;
        }

        if (
          typeof value === "string" &&
          value.length > maxLength
        ) {
          res.status(400).json({
            error: `${field} は${maxLength}文字以内で入力してください。`,
          });

          return;
        }

        if (
          field === "name" &&
          (value === null || !value.trim())
        ) {
          res.status(400).json({
            error: "会社名を入力してください。",
          });

          return;
        }

        addField(
          field,
          field === "rank" &&
          typeof value === "string"
            ? value
                .replace(
                  /[\uFF61-\uFF9F]+/g,
                  (s) => s.normalize("NFKC")
                )
                .replace(
                  /[!-~]/g,
                  (c) =>
                    String.fromCharCode(
                      c.charCodeAt(0) + 0xFEE0
                    )
                )
                .replace(/ /g, "　")
            : value
        );
      }

      // ====================================
      // メモ・特記事項
      // ====================================

      if (hasField("sales_note")) {
        const value = body.sales_note;

        if (
          value !== null &&
          typeof value !== "string"
        ) {
          res.status(400).json({
            error: "メモ・特記事項の入力値が正しくありません。",
          });

          return;
        }

        addField(
          "sales_note",
          value
        );
      }

      // ====================================
      // ソフトID
      // ====================================

      for (const field of idFields) {
        if (!hasField(field)) {
          continue;
        }

        const value = body[field];

        if (
          value === null ||
          value === ""
        ) {
          addField(field, null);

          continue;
        }

        if (
          (
            typeof value !== "string" &&
            typeof value !== "number"
          ) ||
          (
            typeof value === "number" &&
            !Number.isSafeInteger(value)
          ) ||
          !/^[1-9][0-9]*$/.test(String(value)) ||
          String(value).length > 19
        ) {
          res.status(400).json({
            error: `${field} が正しくありません。`,
          });

          return;
        }

        const software = await pool.query(
          `
          SELECT id
          FROM master.software
          WHERE id::text = $1
            AND deleted_at IS NULL
          `,
          [String(value)]
        );

        if (software.rows.length === 0) {
          res.status(400).json({
            error: "指定されたソフトが見つかりません。",
          });

          return;
        }

        addField(
          field,
          String(value)
        );
      }

      // ====================================
      // 都道府県コード
      // ====================================

      if (hasField("pref_code")) {
        const value = body.pref_code;

        if (
          value === null ||
          value === ""
        ) {
          addField(
            "pref_code",
            null
          );
        } else {
          if (
            typeof value !== "string" ||
            !/^\d{2}$/.test(value)
          ) {
            res.status(400).json({
              error: "都道府県コードが正しくありません。",
            });

            return;
          }

          const result = await pool.query(
            `
            SELECT code
            FROM master.prefectures
            WHERE code = $1
            `,
            [value]
          );

          if (result.rows.length === 0) {
            res.status(400).json({
              error: "都道府県が見つかりません。",
            });

            return;
          }

          addField(
            "pref_code",
            value
          );
        }
      }

      // ====================================
      // 営業エリア・市区町村ID
      // ====================================

      const locationIdFields = [
        {
          field: "sales_area_id",
          table: "master.sales_areas",
          label: "営業エリア",
        },
        {
          field: "city_id",
          table: "master.cities",
          label: "区・市町村",
        },
      ] as const;

      for (const item of locationIdFields) {
        if (!hasField(item.field)) {
          continue;
        }

        const value = body[item.field];

        if (
          value === null ||
          value === ""
        ) {
          addField(
            item.field,
            null
          );

          continue;
        }

        if (
          (
            typeof value !== "string" &&
            typeof value !== "number"
          ) ||
          (
            typeof value === "number" &&
            !Number.isSafeInteger(value)
          ) ||
          !/^[1-9]\d{0,18}$/.test(String(value))
        ) {
          res.status(400).json({
            error: `${item.label}のIDが正しくありません。`,
          });

          return;
        }

        const result = await pool.query(
          `
          SELECT id
          FROM ${item.table}
          WHERE id::text = $1
          `,
          [String(value)]
        );

        if (result.rows.length === 0) {
          res.status(400).json({
            error: `${item.label}が見つかりません。`,
          });

          return;
        }

        addField(
          item.field,
          String(value)
        );
      }

      // ====================================
      // 会社個別担当者
      // ====================================

      if (hasField("user_id")) {
        const value = body.user_id;

        if (
          value === null ||
          value === ""
        ) {
          // 個別指定解除
          // 営業エリアの担当者を使用する
          addField("user_id", null);
        } else {
          if (
            (
              typeof value !== "string" &&
              typeof value !== "number"
            ) ||
            (
              typeof value === "number" &&
              !Number.isSafeInteger(value)
            ) ||
            !/^[1-9]\d{0,18}$/.test(String(value))
          ) {
            res.status(400).json({
              error: "担当者IDが正しくありません。",
            });

            return;
          }

          const result = await pool.query(
            `
            SELECT id
            FROM employee.users
            WHERE id::text = $1
              AND deleted_at IS NULL
              AND enabled = TRUE
              AND is_employee = TRUE
            `,
            [String(value)]
          );

          if (result.rows.length === 0) {
            res.status(400).json({
              error: "指定された担当者が見つかりません。",
            });

            return;
          }

          addField(
            "user_id",
            String(value)
          );
        }
      }

      // ====================================
      // 契約情報の変更有無
      // ====================================

      const contractChanged =
        hasField("software_start_date") ||
        hasField("software_years") ||
        hasField("software_end_date");

      let startMonthUpdate:
        string | null = null;

      let endMonthUpdate:
        string | null = null;

      let yearsUpdate:
        number | null = null;

      // 契約開始年月の検証
      if (hasField("software_start_date")) {
        const value =
          body.software_start_date;

        if (
          value !== null &&
          value !== ""
        ) {
          if (!isValidMonth(value)) {
            res.status(400).json({
              error: "契約開始年月が正しくありません。",
            });

            return;
          }

          startMonthUpdate = value;
        }
      }

      // 契約終了年月の検証
      if (hasField("software_end_date")) {
        const value =
          body.software_end_date;

        if (
          value !== null &&
          value !== ""
        ) {
          if (!isValidMonth(value)) {
            res.status(400).json({
              error: "契約終了年月が正しくありません。",
            });

            return;
          }

          endMonthUpdate = value;
        }
      }

      // 契約年数の検証
      if (hasField("software_years")) {
        const value =
          body.software_years;

        if (
          value !== null &&
          value !== ""
        ) {
          if (
            (
              typeof value !== "string" &&
              typeof value !== "number"
            ) ||
            !/^[1-9]\d{0,2}$/.test(String(value))
          ) {
            res.status(400).json({
              error: "契約年数は1以上の整数で入力してください。",
            });

            return;
          }

          yearsUpdate = Number(value);
        }
      }

      // 更新対象なし
      if (
        assignments.length === 0 &&
        !contractChanged
      ) {
        res.status(400).json({
          error: "更新対象の項目がありません。",
        });

        return;
      }

      // ====================================
      // トランザクション開始
      // ====================================

      const client =
        await pool.connect();

      try {
        await client.query("BEGIN");

        // 現在の会社情報を取得・ロック
        const currentResult = await client.query(
          `
          SELECT
            id,
            pref_code,
            sales_area_id,
            city_id,
            TO_CHAR(
              software_start_date
                AT TIME ZONE 'Asia/Tokyo',
              'YYYY-MM'
            ) AS start_month,
            software_years,
            TO_CHAR(
              software_end_date
                AT TIME ZONE 'Asia/Tokyo',
              'YYYY-MM'
            ) AS end_month
          FROM customer.companies
          WHERE id = $1
            AND deleted_at IS NULL
          FOR UPDATE
          `,
          [companyId]
        );

        if (currentResult.rows.length === 0) {
          await client.query("ROLLBACK");

          res.status(404).json({
            error: "会社が見つかりません。",
          });

          return;
        }

        const current =
          currentResult.rows[0];

        // ==================================
        // 所在地情報の整合性検証・名称同期
        // ==================================

        const locationChanged =
          hasField("pref_code") ||
          hasField("sales_area_id") ||
          hasField("city_id");

        if (locationChanged) {
          function normalizeLocationValue(
            value: unknown
          ): string | null {
            if (
              value === null ||
              value === undefined ||
              value === ""
            ) {
              return null;
            }

            return String(value).trim();
          }

          function locationValue(
            field: string
          ): string | null {
            return normalizeLocationValue(
              hasField(field)
                ? body[field]
                : current[field]
            );
          }

          const prefCode =
            locationValue("pref_code");

          const cityId =
            locationValue("city_id");

          let salesAreaId:
            string | null = null;

          let salesAreaName:
            string | null = null;

          let cityName:
            string | null = null;

          let locationError = "";

          // 市区町村から営業エリアを取得
          if (cityId !== null) {
            const cityResult =
              await client.query(
                `
                SELECT
                  c.id,
                  c.name,
                  c.prefecture_code,
                  c.city_code,
                  c.base_city_code,
                  c.sales_area_id,
                  c.enabled,
                  EXISTS (
                    SELECT 1
                    FROM master.cities child
                    WHERE child.prefecture_code =
                          c.prefecture_code
                      AND child.base_city_code =
                          c.base_city_code
                      AND child.city_code <>
                          child.base_city_code
                  ) AS has_children
                FROM master.cities c
                WHERE c.id::text = $1
                `,
                [cityId]
              );

            const city =
              cityResult.rows[0];

            const cityChanged =
              cityId !==
                normalizeLocationValue(
                  current.city_id
                );

            if (!city) {
              locationError =
                "区・市町村が見つかりません。";
            } else if (
              String(
                city.prefecture_code
              ).trim() !== prefCode
            ) {
              locationError =
                "都道府県と区・市町村が一致していません。";
            } else if (
              cityChanged &&
              city.city_code ===
                city.base_city_code &&
              city.has_children
            ) {
              locationError =
                "分割された独自地区を選択してください。";
            } else if (
              cityChanged &&
              !city.enabled
            ) {
              locationError =
                "無効な区・市町村は選択できません。";
            } else {
              cityName =
                city.name ?? null;

              salesAreaId =
                normalizeLocationValue(
                  city.sales_area_id
                );
            }
          }

          // 営業エリアの確認
          if (
            !locationError &&
            salesAreaId !== null
          ) {
            const areaResult =
              await client.query(
                `
                SELECT
                  id,
                  name,
                  prefecture_code
                FROM master.sales_areas
                WHERE id::text = $1
                `,
                [salesAreaId]
              );

            const area =
              areaResult.rows[0];

            if (!area) {
              locationError =
                "営業エリアが見つかりません。";
            } else if (
              String(
                area.prefecture_code
              ).trim() !== prefCode
            ) {
              locationError =
                "都道府県と営業エリアが一致していません。";
            } else {
              salesAreaName =
                area.name ?? null;
            }
          }

          if (locationError) {
            await client.query("ROLLBACK");

            res.status(400).json({
              error: locationError,
            });

            return;
          }

          // 営業エリアIDは市区町村マスターを優先
          const areaAssignmentIndex =
            assignments.findIndex(
              (assignment) =>
                assignment.startsWith(
                  "sales_area_id = "
                )
            );

          if (areaAssignmentIndex >= 0) {
            values[areaAssignmentIndex] =
              salesAreaId;
          } else if (
            salesAreaId !==
              normalizeLocationValue(
                current.sales_area_id
              )
          ) {
            addField(
              "sales_area_id",
              salesAreaId
            );
          }

          // 営業エリア名称を同期
          if (
            salesAreaId !==
              normalizeLocationValue(
                current.sales_area_id
              )
          ) {
            addField(
              "sales_area_name",
              salesAreaName
            );
          }

          // 市区町村名称を同期
          if (
            hasField("city_id") &&
            cityId !==
              normalizeLocationValue(
                current.city_id
              )
          ) {
            addField(
              "chiku_name",
              cityName
            );
          }
        }

        // ==================================
        // 契約情報の更新
        // ==================================

        if (contractChanged) {
          const startMonth: string | null =
            hasField("software_start_date")
              ? startMonthUpdate
              : current.start_month;

          const years: number | null =
            hasField("software_years")
              ? yearsUpdate
              : current.software_years === null
                ? null
                : Number(current.software_years);

          let endMonth: string | null =
            hasField("software_end_date")
              ? endMonthUpdate
              : current.end_month;

          // 契約年数がある場合は自動計算
          if (years !== null) {
            if (
              !Number.isInteger(years) ||
              years < 1 ||
              years > 999
            ) {
              await client.query("ROLLBACK");

              res.status(400).json({
                error: "契約年数は1以上の整数で入力してください。",
              });

              return;
            }

            if (!startMonth) {
              // 開始年月がない場合は計算不可
              endMonth = null;
            } else {
              const startYear = Number(
                startMonth.slice(0, 4)
              );

              const startMonthNumber =
                startMonth.slice(5, 7);

              const endYear =
                startYear + years;

              if (endYear > 9999) {
                await client.query("ROLLBACK");

                res.status(400).json({
                  error: "契約終了年月が範囲外です。",
                });

                return;
              }

              endMonth =
                `${endYear}-${startMonthNumber}`;
            }
          }

          // 契約開始年月
          if (hasField("software_start_date")) {
            addField(
              "software_start_date",
              monthToTimestamp(startMonth)
            );
          }

          // 契約年数
          if (hasField("software_years")) {
            addField(
              "software_years",
              years
            );
          }

          // 契約終了年月
          if (
            years !== null ||
            hasField("software_end_date")
          ) {
            addField(
              "software_end_date",
              monthToTimestamp(endMonth)
            );
          }
        }

        // ==================================
        // 会社情報を更新
        // ==================================

        assignments.push(
          "updated_at = NOW()"
        );

        values.push(companyId);

        const result = await client.query(
          `
          UPDATE customer.companies
          SET ${assignments.join(", ")}
          WHERE id = $${values.length}
            AND deleted_at IS NULL
          RETURNING *
          `,
          values
        );

        await client.query("COMMIT");

        res.json({
          success: true,
          company: result.rows[0],
        });
      } catch (error) {
        await client.query("ROLLBACK");

        throw error;
      } finally {
        client.release();
      }
    } catch (error) {
      console.error(
        "Company update error:",
        error
      );

      res.status(500).json({
        error: "会社情報を保存できませんでした。",
      });
    }
  }
);

// ========================================
// 会社の論理削除
// ========================================

router.delete(
  "/:companyId",
  requireAuth,
  async (req: Request, res: Response) => {
    const companyId =
      String(req.params.companyId);

    if (
      !/^[1-9]\d{0,18}$/.test(companyId) ||
      BigInt(companyId) >
        BigInt("9223372036854775807")
    ) {
      res.status(400).json({
        error: "会社IDが正しくありません。",
      });

      return;
    }

    try {
      // 会社本体のみ論理削除
      // 担当者・訪問履歴・納品情報などは保持
      const result = await pool.query(
        `
        UPDATE customer.companies
        SET
          deleted_at = NOW(),
          updated_at = NOW()
        WHERE id = $1
          AND deleted_at IS NULL
        RETURNING id
        `,
        [companyId]
      );

      if (result.rows.length === 0) {
        res.status(404).json({
          error: "会社が見つからないか、既に削除されています。",
        });

        return;
      }

      res.json({
        success: true,
        companyId: String(
          result.rows[0].id
        ),
      });
    } catch (error) {
      console.error(
        "Company delete error:",
        error
      );

      res.status(500).json({
        error: "会社情報を削除できませんでした。",
      });
    }
  }
);

export default router;
