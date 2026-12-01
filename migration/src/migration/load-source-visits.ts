import type { RowDataPacket } from "mysql2";
import { customerDb, salesDb } from "../database.js";
import type { PartyMapping } from "./load-mappings.js";

const BATCH_SIZE = 500;

export interface SourceVisits {
  customerVisits: RowDataPacket[];
  salesVisits: RowDataPacket[];
}

async function loadVisits(
  db: typeof customerDb,
  table: string,
  companyIdColumn: string,
  companyIds: string[]
): Promise<RowDataPacket[]> {
  const result: RowDataPacket[] = [];

  for (let i = 0; i < companyIds.length; i += BATCH_SIZE) {
    const batch = companyIds.slice(i, i + BATCH_SIZE);
    const placeholders = batch.map(() => "?").join(", ");

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM ${table}
       WHERE ${companyIdColumn} IN (${placeholders})`,
      batch
    );

    result.push(...rows);
  }

  return result;
}

export async function loadSourceVisits(
  mappings: PartyMapping[]
): Promise<SourceVisits> {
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

  const customerVisits = await loadVisits(
    customerDb,
    "T_Houmon",
    "Kokyaku_ID",
    customerIds
  );

  const salesVisits = await loadVisits(
    salesDb,
    "Houmon",
    "Kokyak_CD",
    salesIds
  );

  return { customerVisits, salesVisits };
}