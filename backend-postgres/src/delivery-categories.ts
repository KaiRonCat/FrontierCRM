import { Router } from "express";
import { pool } from "./postgres-conn.js";
import { requireAdmin } from "./admin-auth.js";

const router = Router();

router.use(requireAdmin);

const flagKeys = [
  "show_item_name",
  "show_delivery_date",
  "show_maker",
  "show_software_id",
  "show_model_number",
  "show_serial_number",
  "show_start_date",
  "show_years",
  "show_end_date",
  "show_contract_type",
  "show_fee_type",
  "show_amount",
  "show_has_maintenance",
  "show_ownership",
  "show_memo",
] as const;

const defaultFields = [
  ["商品・機器名称", "text"],
  ["納品日", "date"],
  ["メーカー名", "text"],
  ["ソフトウェアマスター", "master"],
  ["品番", "text"],
  ["製造番号", "text"],
  ["保証・契約開始日", "date"],
  ["保証・契約期間", "decimal"],
  ["保証・契約終了日", "date"],
  ["契約区分", "select"],
  ["料金区分", "select"],
  ["金額", "money"],
  ["保守あり・なし", "boolean"],
  ["所有区分", "select"],
  ["備考", "textarea"],
] as const;

const inputTypes = new Set([
  "text",
  "textarea",
  "integer",
  "decimal",
  "money",
  "date",
  "boolean",
  "select",
  "master",
]);

interface FieldSetting {
  label: string;
  type: string;
  enabled: boolean;
  required: boolean;
  sort_no: number;
  options: string[];
  master?: string;
}

type FieldSettings = Record<string, FieldSetting>;

function getFieldId(index: number): string {
  return `field_${String(index + 1).padStart(2, "0")}`;
}

// 初期項目設定
function createDefaultSettings(
  data: Record<string, unknown>
): FieldSettings {
  const settings: FieldSettings = {};

  for (let index = 0; index < 25; index++) {
    const field = defaultFields[index];
    const flag = flagKeys[index];

    settings[getFieldId(index)] = {
      label: field?.[0] ?? "",
      type: field?.[1] ?? "text",
      enabled: flag ? data[flag] === true : false,
      required: false,
      sort_no: index + 1,
      options: [],
    };
  }

  return settings;
}

// 項目設定の検証
function validateFieldSettings(
  value: unknown
): FieldSettings | null {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return null;
  }

  const source = value as Record<string, unknown>;

  if (Object.keys(source).length !== 25) {
    return null;
  }

  const settings: FieldSettings = {};
  const sortNumbers = new Set<number>();

  for (let index = 0; index < 25; index++) {
    const fieldId = getFieldId(index);
    const raw = source[fieldId];

    if (
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw)
    ) {
      return null;
    }

    const field = raw as Record<string, unknown>;

    if (
      typeof field.label !== "string" ||
      field.label.trim().length > 100 ||
      typeof field.type !== "string" ||
      !inputTypes.has(field.type) ||
      typeof field.enabled !== "boolean" ||
      typeof field.required !== "boolean" ||
      typeof field.sort_no !== "number" ||
      !Number.isInteger(field.sort_no) ||
      field.sort_no < 1 ||
      field.sort_no > 25 ||
      sortNumbers.has(field.sort_no) ||
      !Array.isArray(field.options) ||
      !field.options.every(
        (option) =>
          typeof option === "string" &&
          option.trim().length > 0
      )
    ) {
      return null;
    }

    if (field.enabled && !field.label.trim()) {
      return null;
    }

    if (field.required && !field.enabled) {
      return null;
    }

    if (
      field.master !== undefined &&
      typeof field.master !== "string"
    ) {
      return null;
    }

    sortNumbers.add(field.sort_no);

    const setting: FieldSetting = {
      label: field.label.trim(),
      type: field.type,
      enabled: field.enabled,
      required: field.required,
      sort_no: field.sort_no,
      options: field.options.map(
        (option: string) => option.trim()
      ),
    };

    if (typeof field.master === "string") {
      setting.master = field.master.trim();
    }

    settings[fieldId] = setting;
  }

  return settings;
}

// 納品区分の入力内容検証
function validateData(body: unknown) {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return null;
  }

  const data = body as Record<string, unknown>;

  if (
    typeof data.category_name !== "string" ||
    !data.category_name.trim() ||
    data.category_name.trim().length > 50 ||
    typeof data.sort_no !== "number" ||
    !Number.isInteger(data.sort_no) ||
    data.sort_no < 1
  ) {
    return null;
  }

  let settings: FieldSettings | null = null;

  if (data.field_settings !== undefined) {
    settings = validateFieldSettings(
      data.field_settings
    );

    if (!settings) {
      return null;
    }
  } else {
    if (
      !flagKeys.every(
        (key) => typeof data[key] === "boolean"
      )
    ) {
      return null;
    }
  }

  return {
    category_name: data.category_name.trim(),
    sort_no: data.sort_no,
    settings,
    legacyData: data,
  };
}

// 納品区分一覧取得
router.get("/", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id::text AS id,
        category_name,
        sort_no,
        ${flagKeys.join(", ")},
        field_settings,
        created_at,
        updated_at
      FROM master.delivery_categories
      WHERE deleted_at IS NULL
      ORDER BY sort_no, id
    `);

    res.json(result.rows);
  } catch (error) {
    console.error(
      "Delivery category list error:",
      error
    );

    res.status(500).json({
      error: "納品区分一覧を取得できませんでした。",
    });
  }
});

// 納品区分の新規登録
router.post("/", async (req, res) => {
  const data = validateData(req.body);

  if (!data) {
    res.status(400).json({
      error: "登録内容が正しくありません。",
    });
    return;
  }

  const settings =
    data.settings ??
    createDefaultSettings(data.legacyData);

  const columns = [
    "category_name",
    "sort_no",
    ...flagKeys,
    "field_settings",
  ];

  const values = [
    data.category_name,
    data.sort_no,
    ...flagKeys.map(
      (_, index) =>
        settings[getFieldId(index)]!.enabled
    ),
    JSON.stringify(settings),
  ];

  const placeholders = columns.map(
    (_, index) => `$${index + 1}`
  );

  try {
    const result = await pool.query(
      `
        INSERT INTO master.delivery_categories (
          ${columns.join(", ")},
          created_at,
          updated_at
        )
        VALUES (
          ${placeholders.join(", ")},
          NOW(),
          NOW()
        )
        RETURNING id::text AS id
      `,
      values
    );

    res.status(201).json({
      success: true,
      id: result.rows[0].id,
    });
  } catch (error) {
    console.error(
      "Delivery category create error:",
      error
    );

    res.status(500).json({
      error: "納品区分を登録できませんでした。",
    });
  }
});

// 分類の表示順保存
router.put("/reorder", async (req, res) => {
  const { ids } = req.body ?? {};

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

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(`
      SELECT id::text AS id
      FROM master.delivery_categories
      WHERE deleted_at IS NULL
      FOR UPDATE
    `);

    const existingIds = new Set(
      result.rows.map((row) => row.id)
    );

    if (
      ids.length !== result.rows.length ||
      !ids.every(
        (id: string) => existingIds.has(id)
      )
    ) {
      await client.query("ROLLBACK");

      res.status(409).json({
        error:
          "一覧が変更されています。再読み込みしてください。",
      });
      return;
    }

    for (
      let index = 0;
      index < ids.length;
      index++
    ) {
      await client.query(
        `
          UPDATE master.delivery_categories
          SET
            sort_no = $1,
            updated_at = NOW()
          WHERE id = $2
            AND deleted_at IS NULL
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

    console.error(
      "Delivery category reorder error:",
      error
    );

    res.status(500).json({
      error: "表示順を保存できませんでした。",
    });
  } finally {
    client.release();
  }
});

// 納品区分の更新
router.put("/:id", async (req, res) => {
  const { id } = req.params;
  const data = validateData(req.body);

  if (
    typeof id !== "string" ||
    !/^\d+$/.test(id) ||
    !data
  ) {
    res.status(400).json({
      error: "更新内容が正しくありません。",
    });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const current = await client.query(
      `
        SELECT field_settings
        FROM master.delivery_categories
        WHERE id = $1
          AND deleted_at IS NULL
        FOR UPDATE
      `,
      [id]
    );

    if (current.rowCount === 0) {
      await client.query("ROLLBACK");

      res.status(404).json({
        error: "納品区分が見つかりません。",
      });
      return;
    }

    const currentSettings =
      validateFieldSettings(
        current.rows[0].field_settings
      );

    const settings =
      data.settings ??
      currentSettings ??
      createDefaultSettings(data.legacyData);

    // 旧画面からの更新では既存の項目設定を維持
    if (!data.settings) {
      for (
        let index = 0;
        index < flagKeys.length;
        index++
      ) {
        const field =
          settings[getFieldId(index)]!;

        const flag = flagKeys[index]!;

        field.enabled =
          data.legacyData[flag] === true;

        if (!field.enabled) {
          field.required = false;
        }
      }
    }

    // 使用済み項目のデータ型変更を防止
    if (currentSettings) {
      for (let index = 0; index < 25; index++) {
        const fieldId = getFieldId(index);

        const before = currentSettings[fieldId]!;
        const after = settings[fieldId]!;

        if (
          before.type === after.type &&
          before.master === after.master
        ) {
          continue;
        }

        const used = await client.query(
          `
            SELECT 1
            FROM customer.company_deliveries
            WHERE category_id = $1
              AND field_values ? $2::text
              AND field_values -> $2::text
                  <> 'null'::jsonb
            LIMIT 1
          `,
          [id, fieldId]
        );

        if (used.rows.length > 0) {
          await client.query("ROLLBACK");

          res.status(409).json({
            error:
              `「${before.label}」には登録済みデータがあるため、入力形式または参照マスターを変更できません。`,
          });
          return;
        }
      }
    }

    const columns = [
      "category_name",
      "sort_no",
      ...flagKeys,
      "field_settings",
    ];

    const values = [
      data.category_name,
      data.sort_no,
      ...flagKeys.map(
        (_, index) =>
          settings[getFieldId(index)]!.enabled
      ),
      JSON.stringify(settings),
    ];

    const assignments = columns.map(
      (column, index) =>
        `${column} = $${index + 1}`
    );

    await client.query(
      `
        UPDATE master.delivery_categories
        SET
          ${assignments.join(", ")},
          updated_at = NOW()
        WHERE id = $${values.length + 1}
          AND deleted_at IS NULL
      `,
      [...values, id]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error(
      "Delivery category update error:",
      error
    );

    res.status(500).json({
      error: "納品区分を更新できませんでした。",
    });
  } finally {
    client.release();
  }
});

export default router;