import { Router } from "express";
import { pool } from "./postgres-conn.js";
import { requireAuth } from "./admin-auth.js";

const router = Router();

const tables = {
  contacts: {
    table: "customer.company_contacts",
    fields: {
      name: "text255",
      role: "text255",
      mobile: "text50",
    },
  },

  deliveries: {
    table: "customer.company_deliveries",
    fields: {
      category_id: "id",
      delivery_date: "date",
      start_date: "date",
      end_date: "date",
      years: "numeric",
      amount: "numeric",
      has_maintenance: "boolean",
    },
  },

  legacyRecords: {
    table: "customer.company_legacy_data",
    fields: {
      hardware_text: "text",
      pc_text: "text",
      printer_text: "text",
      soft_text: "text",
      internet: "text",
      virus_soft: "text",
      hoshou: "text",
      webupdate: "text",
    },
  },
} as const;

type Group = keyof typeof tables;

function isObject(
  value: unknown
): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function isValidId(value: unknown): boolean {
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
    BigInt(id) <= BigInt("9223372036854775807")
  );
}

function normalizeValue(
  field: string,
  type: string,
  value: unknown
): unknown {
  if (value === null || value === "") {
    return null;
  }

  switch (type) {
    case "id": {
      if (!isValidId(value)) {
        throw new Error(
          `${field} が正しくありません。`
        );
      }

      return String(value);
    }

    case "text":
    case "text255":
    case "text50": {
      if (typeof value !== "string") {
        throw new Error(
          `${field} の入力値が正しくありません。`
        );
      }

      const maxLength =
        type === "text255"
          ? 255
          : type === "text50"
            ? 50
            : null;

      if (
        maxLength !== null &&
        value.length > maxLength
      ) {
        throw new Error(
          `${field} は${maxLength}文字以内で入力してください。`
        );
      }

      return value;
    }

    case "date": {
      if (
        typeof value !== "string" ||
        !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)
      ) {
        throw new Error(
          `${field} の日付が正しくありません。`
        );
      }

      const date = new Date(
        `${value}T00:00:00Z`
      );

      if (
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value
      ) {
        throw new Error(
          `${field} の日付が正しくありません。`
        );
      }

      return `${value}T00:00:00+09:00`;
    }

    case "numeric": {
      if (
        typeof value !== "string" &&
        typeof value !== "number"
      ) {
        throw new Error(
          `${field} の数値が正しくありません。`
        );
      }

      const text = String(value).trim();

      if (
        !/^-?\d+(\.\d+)?$/.test(text) ||
        text.length > 50
      ) {
        throw new Error(
          `${field} の数値が正しくありません。`
        );
      }

      return text;
    }

    case "boolean": {
      if (typeof value !== "boolean") {
        throw new Error(
          `${field} の選択値が正しくありません。`
        );
      }

      return value;
    }

    default:
      throw new Error(
        "更新項目が正しくありません。"
      );
  }
}

interface UpdateRecord {
  group: Group;
  id: string;
  isNew: boolean;
  fields: Record<string, unknown>;
  fieldValues: Record<string, unknown>;
}

const deliveryFieldColumns: Record<string, string> = {
  field_02: "delivery_date",
  field_07: "start_date",
  field_08: "years",
  field_09: "end_date",
  field_12: "amount",
  field_13: "has_maintenance",
};

function normalizeDeliveryField(
  field: string,
  value: unknown
): unknown {
  if (value === null || value === "") {
    return null;
  }

  if (
    typeof value !== "string" &&
    typeof value !== "number" &&
    typeof value !== "boolean"
  ) {
    throw new Error(
      `${field} の入力値が正しくありません。`
    );
  }

  return value;
}

// ========================================
// 顧客情報の一括更新
// ========================================

router.patch(
  "/:companyId/customer-info",
  requireAuth,
  async (req, res) => {
    const companyId = String(
      req.params.companyId
    );

    if (!isValidId(companyId)) {
      res.status(400).json({
        error: "会社IDが正しくありません。",
      });

      return;
    }

    const body: unknown = req.body;

    if (!isObject(body)) {
      res.status(400).json({
        error: "更新データが正しくありません。",
      });

      return;
    }

    const updates: UpdateRecord[] = [];

    const groups: Group[] = [
      "contacts",
      "deliveries",
      "legacyRecords",
    ];

    let customerNoteChanged = false;
    let customerNote: unknown = null;

    try {
      for (const key of Object.keys(body)) {
        if (key === "customer_note") {
          customerNote = normalizeValue(
            "customer_note",
            "text",
            body[key]
          );

          customerNoteChanged = true;

          continue;
        }

        if (!groups.includes(key as Group)) {
          throw new Error(
            "更新対象が正しくありません。"
          );
        }
      }

      for (const group of groups) {
        const records = body[group];

        if (records === undefined) {
          continue;
        }

        if (!Array.isArray(records)) {
          throw new Error(
            "更新データが正しくありません。"
          );
        }

        const usedIds = new Set<string>();

        const definitions =
          tables[group].fields as Record<
            string,
            string
          >;

        for (const record of records) {
          if (
            !isObject(record) ||
            !isObject(record.fields)
          ) {
            throw new Error(
              "更新データが正しくありません。"
            );
          }

          const id = String(record.id ?? "");

          const isNew =
            group === "deliveries" &&
            /^new-[a-zA-Z0-9-]{1,80}$/.test(id);

          if (!isNew && !isValidId(record.id)) {
            throw new Error(
              "更新対象のIDが正しくありません。"
            );
          }

          if (usedIds.has(id)) {
            throw new Error(
              "更新対象が重複しています。"
            );
          }

          usedIds.add(id);

          const fields: Record<
            string,
            unknown
          > = {};

          const fieldValues: Record<
            string,
            unknown
          > = {};

          for (
            const [field, value]
            of Object.entries(record.fields)
          ) {
            if (
              group === "deliveries" &&
              /^field_(0[1-9]|1[0-9]|2[0-5])$/.test(field)
            ) {
              fieldValues[field] =
                normalizeDeliveryField(
                  field,
                  value
                );

              const column =
                deliveryFieldColumns[field];

              if (column) {
                fields[column] = normalizeValue(
                  column,
                  definitions[column]!,
                  value
                );
              }

              continue;
            }

            if (
              !Object.prototype.hasOwnProperty.call(
                definitions,
                field
              )
            ) {
              throw new Error(
                `${field} は更新できません。`
              );
            }

            fields[field] = normalizeValue(
              field,
              definitions[field]!,
              value
            );
          }

          if (isNew && !fields.category_id) {
            throw new Error(
              "納品分類を選択してください。"
            );
          }

          if (
            Object.keys(fields).length > 0 ||
            Object.keys(fieldValues).length > 0
          ) {
            updates.push({
              group,
              id,
              isNew,
              fields,
              fieldValues,
            });
          }
        }
      }

      if (updates.length > 1000) {
        throw new Error(
          "更新件数が多すぎます。"
        );
      }
    } catch (error) {
      res.status(400).json({
        error:
          error instanceof Error
            ? error.message
            : "入力値が正しくありません。",
      });

      return;
    }

    try {
      const client = await pool.connect();

      try {
        await client.query("BEGIN");

        const company = await client.query(
          `
          SELECT id
          FROM customer.companies
          WHERE id = $1
            AND deleted_at IS NULL
          FOR UPDATE
          `,
          [companyId]
        );

        if (company.rows.length === 0) {
          await client.query("ROLLBACK");

          res.status(404).json({
            error: "会社が見つかりません。",
          });

          return;
        }

        if (customerNoteChanged) {
          await client.query(
            `
            UPDATE customer.companies
            SET customer_note = $1,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $2
            `,
            [customerNote, companyId]
          );
        }

        const createdIds: Record<
          string,
          string
        > = {};

        for (const update of updates) {
          const table =
            tables[update.group].table;

          if (
            update.group === "deliveries" &&
            Object.prototype.hasOwnProperty.call(
              update.fields,
              "category_id"
            )
          ) {
            const category = await client.query(
              `
              SELECT id
              FROM master.delivery_categories
              WHERE id = $1
                AND deleted_at IS NULL
              `,
              [update.fields.category_id]
            );

            if (category.rows.length === 0) {
              await client.query("ROLLBACK");

              res.status(400).json({
                error: "納品分類が正しくありません。",
              });

              return;
            }
          }

          // 新規納品明細
          if (update.isNew) {
            const columns: string[] = [
              "company_id",
            ];

            const values: unknown[] = [
              companyId,
            ];

            for (
              const [field, value]
              of Object.entries(update.fields)
            ) {
              columns.push(field);
              values.push(value);
            }

            columns.push("field_values");

            values.push(
              JSON.stringify(update.fieldValues)
            );

            const placeholders = values.map(
              (_, index) => `$${index + 1}`
            );

            columns.push(
              "created_at",
              "updated_at"
            );

            placeholders.push(
              "CURRENT_TIMESTAMP",
              "CURRENT_TIMESTAMP"
            );

            const result = await client.query(
              `
              INSERT INTO customer.company_deliveries
              (${columns.join(", ")})
              VALUES (${placeholders.join(", ")})
              RETURNING id
              `,
              values
            );

            createdIds[update.id] = String(
              result.rows[0].id
            );

            continue;
          }

          // 既存明細・担当者・旧顧客情報
          const assignments: string[] = [];
          const values: unknown[] = [];

          for (
            const [field, value]
            of Object.entries(update.fields)
          ) {
            values.push(value);

            assignments.push(
              `${field} = $${values.length}`
            );
          }

          if (update.group === "deliveries") {
            if (
              Object.keys(update.fieldValues)
                .length > 0
            ) {
              values.push(
                JSON.stringify(
                  update.fieldValues
                )
              );

              assignments.push(
                `field_values =
                  COALESCE(field_values, '{}'::jsonb)
                  || $${values.length}::jsonb`
              );
            }

            assignments.push(
              "updated_at = CURRENT_TIMESTAMP"
            );
          }

          values.push(update.id);

          const idIndex = values.length;

          values.push(companyId);

          const companyIndex = values.length;

          const activeCondition =
            update.group === "deliveries"
              ? "AND deleted_at IS NULL"
              : "";

          const result = await client.query(
            `
            UPDATE ${table}
            SET ${assignments.join(", ")}
            WHERE id = $${idIndex}
              AND company_id = $${companyIndex}
              ${activeCondition}
            RETURNING id
            `,
            values
          );

          if (result.rows.length === 0) {
            await client.query("ROLLBACK");

            res.status(409).json({
              error:
                "更新対象が見つかりません。会社情報を再読み込みしてください。",
            });

            return;
          }
        }

        await client.query("COMMIT");

        res.json({
          success: true,
          updated:
            updates.length +
            (customerNoteChanged ? 1 : 0),
          createdIds,
        });
      } catch (error) {
        await client.query("ROLLBACK");

        throw error;
      } finally {
        client.release();
      }
    } catch (error) {
      console.error(
        "Customer information update error:",
        error
      );

      res.status(500).json({
        error:
          "顧客情報を保存できませんでした。",
      });
    }
  }
);

export default router;
