import type { RowDataPacket } from "mysql2";
import { customerDb, salesDb } from "../database.js";
import type { PartyMapping } from "./load-mappings.js";

const BATCH_SIZE = 500;

export type SourceRow = RowDataPacket & {
  [key: string]: unknown;
};

export interface SourceCompanies {
  customers: Map<string, SourceRow>;
  sales: Map<string, SourceRow>;
}

async function loadRows(
  db: typeof customerDb,
  table: string,
  idColumn: string,
  ids: string[]
): Promise<Map<string, SourceRow>> {
  const result = new Map<string, SourceRow>();

  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    const batch = ids.slice(i, i + BATCH_SIZE);
    const placeholders = batch.map(() => "?").join(", ");

    const [rows] = await db.query<SourceRow[]>(
      `SELECT * FROM ${table} WHERE ${idColumn} IN (${placeholders})`,
      batch
    );

    for (const row of rows) {
      result.set(String(row[idColumn]), row);
    }
  }

  return result;
}

export async function loadSourceCompanies(
  mappings: PartyMapping[]
): Promise<SourceCompanies> {
  const customerIds = [
    ...new Set(
      mappings
        .map((m) => m.customer_source_id)
        .filter((id) => id !== "未選択")
    ),
  ];

  const salesIds = [
    ...new Set(
      mappings
        .map((m) => m.eigyou_source_id)
        .filter((id) => id !== "未選択")
    ),
  ];

  const customers = await loadRows(
    customerDb,
    "T_Kokyaku",
    "Kokyaku_ID",
    customerIds
  );

  const sales = await loadRows(
    salesDb,
    "Kokyak",
    "CD",
    salesIds
  );

  return { customers, sales };
}