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
    const customerRow =
      item.customerRow as Record<string, unknown> | null;

    // 顧客DBにデータがない会社は対象外
    if (!customerRow) continue;

    const getText = (
      row: Record<string, unknown>,
      column: string
    ): string => {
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

    // 顧客DBの代表者情報
    // 営業DBの代表者情報とは独立して管理する。
    const representative = getText(customerRow, "Daihyou");

    if (representative) {
      contacts.push({
        mergedCompanyId: item.mergedId,
        name: representative,
        role: "代表者",
        mobile: null,
      });
    }
  }

  return contacts;
}
