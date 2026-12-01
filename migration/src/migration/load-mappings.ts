import type { RowDataPacket } from "mysql2";
import { mappingDb } from "../database.js";

export interface PartyMapping extends RowDataPacket {
  id: number;
  customer_source_id: string;
  eigyou_source_id: string;
  adopted_source: string | null;
  merged_party_id: number;
}

export async function loadMappings(): Promise<PartyMapping[]> {
  const [rows] = await mappingDb.query<PartyMapping[]>(`
    SELECT
      id,
      customer_source_id,
      eigyou_source_id,
      adopted_source,
      merged_party_id
    FROM mapping_party_merges
    ORDER BY id
  `);

  return rows;
}