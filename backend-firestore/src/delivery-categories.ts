import { Router } from "express";
import { adminDb } from "@frontier/firebase-auth";
import { requireAdmin } from "./admin-auth.js";

const router = Router();

router.use(requireAdmin);

const deliveryCollection =
  adminDb.collection("delivery_categories");

const companyDeliveriesCollection =
  adminDb.collection("company_deliveries");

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

// ドキュメントIDの検証
function isValidId(id: unknown): id is string {
  return (
    typeof id === "string" &&
    id.trim() !== "" &&
    !id.includes("/") &&
    id !== "." &&
    id !== ".."
  );
}

// 旧フィールドとの互換性維持
function createLegacyFlags(
  settings: FieldSettings
): Record<string, boolean> {
  return Object.fromEntries(
    flagKeys.map((key, index) => [
      key,
      settings[getFieldId(index)]!.enabled,
    ])
  );
}

// 納品区分一覧取得
router.get("/", async (_req, res) => {
  try {
    const snapshot = await deliveryCollection.get();

    const categories = snapshot.docs
      .filter(
        (document) =>
          document.data().deleted_at == null
      )
      .map((document) => {
        const data = document.data();

        const settings =
          validateFieldSettings(data.field_settings) ??
          createDefaultSettings(data);

        return {
          id: document.id,
          category_name: String(
            data.category_name ?? ""
          ),
          sort_no: Number(data.sort_no ?? 0),
          ...createLegacyFlags(settings),
          field_settings: settings,
          created_at: data.created_at ?? null,
          updated_at: data.updated_at ?? null,
        };
      })
      .sort((a, b) => {
        return (
          a.sort_no - b.sort_no ||
          a.id.localeCompare(b.id)
        );
      });

    res.json(categories);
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

  try {
    const now = new Date();

    const reference = await deliveryCollection.add({
      category_name: data.category_name,
      sort_no: data.sort_no,
      ...createLegacyFlags(settings),
      field_settings: settings,
      created_at: now,
      updated_at: now,
    });

    res.status(201).json({
      success: true,
      id: reference.id,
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
    ids.length > 500 ||
    !ids.every(isValidId) ||
    new Set(ids).size !== ids.length
  ) {
    res.status(400).json({
      error: "表示順の指定が正しくありません。",
    });
    return;
  }

  try {
    const updated = await adminDb.runTransaction(
      async (transaction) => {
        const snapshot = await transaction.get(
          deliveryCollection
        );

        const activeDocuments = snapshot.docs.filter(
          (document) =>
            document.data().deleted_at == null
        );

        const existingIds = new Set(
          activeDocuments.map(
            (document) => document.id
          )
        );

        if (
          ids.length !== activeDocuments.length ||
          !ids.every(
            (id: string) => existingIds.has(id)
          )
        ) {
          return false;
        }

        const now = new Date();

        ids.forEach(
          (id: string, index: number) => {
            transaction.update(
              deliveryCollection.doc(id),
              {
                sort_no: index + 1,
                updated_at: now,
              }
            );
          }
        );

        return true;
      }
    );

    if (!updated) {
      res.status(409).json({
        error:
          "一覧が変更されています。再読み込みしてください。",
      });
      return;
    }

    res.json({
      success: true,
    });
  } catch (error) {
    console.error(
      "Delivery category reorder error:",
      error
    );

    res.status(500).json({
      error: "表示順を保存できませんでした。",
    });
  }
});

// 納品区分の更新
router.put("/:id", async (req, res) => {
  const { id } = req.params;
  const data = validateData(req.body);

  if (!isValidId(id) || !data) {
    res.status(400).json({
      error: "更新内容が正しくありません。",
    });
    return;
  }

  try {
    const reference = deliveryCollection.doc(id);

    const result = await adminDb.runTransaction(
      async (transaction) => {
        const snapshot = await transaction.get(
          reference
        );

        const currentData = snapshot.data();

        if (
          !snapshot.exists ||
          !currentData ||
          currentData.deleted_at != null
        ) {
          return {
            status: 404,
            error: "納品区分が見つかりません。",
          };
        }

        const currentSettings =
          validateFieldSettings(
            currentData.field_settings
          );

        const settings =
          data.settings ??
          currentSettings ??
          createDefaultSettings(currentData);

        // 旧画面からの更新では項目設定を維持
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

        // 入力形式・参照マスターの変更を確認
        const changedFields: string[] = [];

        if (currentSettings) {
          for (
            let index = 0;
            index < 25;
            index++
          ) {
            const fieldId = getFieldId(index);

            const before =
              currentSettings[fieldId]!;

            const after =
              settings[fieldId]!;

            if (
              before.type !== after.type ||
              before.master !== after.master
            ) {
              changedFields.push(fieldId);
            }
          }
        }

        // 使用済み項目のデータ型変更を防止
        if (
          currentSettings &&
          changedFields.length > 0
        ) {
          const deliveries =
            await transaction.get(
              companyDeliveriesCollection.where(
                "category_id",
                "==",
                id
              )
            );

          for (const fieldId of changedFields) {
            const used = deliveries.docs.some(
              (document) => {
                const values =
                  document.data().field_values;

                return values?.[fieldId] != null;
              }
            );

            if (used) {
              const before =
                currentSettings[fieldId]!;

              return {
                status: 409,
                error:
                  `「${before.label}」には登録済みデータがあるため、入力形式または参照マスターを変更できません。`,
              };
            }
          }
        }

        transaction.update(reference, {
          category_name: data.category_name,
          sort_no: data.sort_no,
          ...createLegacyFlags(settings),
          field_settings: settings,
          updated_at: new Date(),
        });

        return {
          status: 200,
          error: "",
        };
      }
    );

    if (result.status !== 200) {
      res.status(result.status).json({
        error: result.error,
      });
      return;
    }

    res.json({
      success: true,
    });
  } catch (error) {
    console.error(
      "Delivery category update error:",
      error
    );

    res.status(500).json({
      error: "納品区分を更新できませんでした。",
    });
  }
});

export default router;