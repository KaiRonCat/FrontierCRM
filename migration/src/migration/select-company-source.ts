import type { PartyMapping } from "./load-mappings.js";
import type {
  SourceCompanies,
  SourceRow,
} from "./load-source-companies.js";

export interface SelectedCompanySource {
  mergedId: number;
  source: "KOKYAKU" | "EIGYOU";
  row: SourceRow;
  customerRow: SourceRow | null;
  salesRow: SourceRow | null;
  customerSourceId: string;
  salesSourceId: string;
}

export interface CompanySourceSelection {
  selected: SelectedCompanySource[];
  errors: string[];
}

export function selectCompanySources(
  mappings: PartyMapping[],
  sources: SourceCompanies
): CompanySourceSelection {
  const selected: SelectedCompanySource[] = [];
  const errors: string[] = [];

  for (const mapping of mappings) {
    const hasCustomer = mapping.customer_source_id !== "未選択";
    const hasSales = mapping.eigyou_source_id !== "未選択";

    if (!hasCustomer && !hasSales) {
      errors.push(
        `名寄せID ${mapping.id}: 顧客ID・営業IDが両方未選択です。`
      );
      continue;
    }

    let source: "KOKYAKU" | "EIGYOU";

    if (hasCustomer && !hasSales) {
      source = "KOKYAKU";
    } else if (!hasCustomer && hasSales) {
      source = "EIGYOU";
    } else if (
      mapping.adopted_source === "KOKYAKU" ||
      mapping.adopted_source === "EIGYOU"
    ) {
      source = mapping.adopted_source;
    } else {
      errors.push(
        `名寄せID ${mapping.id}: 採用元が未設定または不正です。`
      );
      continue;
    }

    const row =
      source === "KOKYAKU"
        ? sources.customers.get(mapping.customer_source_id)
        : sources.sales.get(mapping.eigyou_source_id);

    if (!row) {
      errors.push(
        `名寄せID ${mapping.id}: 採用元 ${source} の旧データが見つかりません。`
      );
      continue;
    }

    const customerRow = hasCustomer
      ? sources.customers.get(mapping.customer_source_id) ?? null
      : null;

    const salesRow = hasSales
      ? sources.sales.get(mapping.eigyou_source_id) ?? null
      : null;

    selected.push({
      mergedId: mapping.merged_party_id,
      source,
      row,
      customerRow,
      salesRow,
      customerSourceId: mapping.customer_source_id,
      salesSourceId: mapping.eigyou_source_id,
    });
  }

  return { selected, errors };
}