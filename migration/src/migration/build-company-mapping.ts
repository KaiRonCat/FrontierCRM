import type { PartyMapping } from "./load-mappings.js";

export interface CompanyMapping {
  customerIdToMergedId: Map<string, number>;
  salesIdToMergedId: Map<string, number>;
}

export function buildCompanyMapping(
  mappings: PartyMapping[]
): CompanyMapping {
  const customerIdToMergedId = new Map<string, number>();
  const salesIdToMergedId = new Map<string, number>();

  for (const mapping of mappings) {
    if (mapping.customer_source_id !== "未選択") {
      customerIdToMergedId.set(
        mapping.customer_source_id,
        mapping.merged_party_id
      );
    }

    if (mapping.eigyou_source_id !== "未選択") {
      salesIdToMergedId.set(
        mapping.eigyou_source_id,
        mapping.merged_party_id
      );
    }
  }

  return {
    customerIdToMergedId,
    salesIdToMergedId,
  };
}