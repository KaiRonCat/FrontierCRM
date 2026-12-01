import type { SelectedCompanySource } from "./select-company-source.js";

export interface ConvertedContact {
  mergedCompanyId: number;
  name: string;
  role: "PC担当者" | "代表者";
  mobile: string | null;
}

export function convertContacts(
  selected: SelectedCompanySource[]
): ConvertedContact[] {
  const contacts: ConvertedContact[] = [];

  for (const item of selected) {
    const customerRow = item.customerRow as Record<string, unknown> | null;
    const salesRow = item.salesRow as Record<string, unknown> | null;

    const getText = (
      row: Record<string, unknown> | null,
      column: string
    ): string => {
      if (!row) return "";
      const value = row[column];
      return value == null ? "" : String(value).trim();
    };

    // 顧客DBのPC担当者情報
    const pcTanto = getText(customerRow, "PC_Tanto");

    if (pcTanto) {
      contacts.push({
        mergedCompanyId: item.mergedId,
        name: pcTanto,
        role: "PC担当者",
        mobile: null,
      });
    }

    // 代表者情報は基本情報の採用元に従う
    const representativeRow =
      item.source === "KOKYAKU" ? customerRow : salesRow;

    const name = getText(representativeRow, "Daihyou");
    const mobile =
      item.source === "EIGYOU"
        ? getText(salesRow, "Keitai")
        : "";

    if (name || mobile) {
      contacts.push({
        mergedCompanyId: item.mergedId,
        name,
        role: "代表者",
        mobile: mobile || null,
      });
    }
  }

  return contacts;
}