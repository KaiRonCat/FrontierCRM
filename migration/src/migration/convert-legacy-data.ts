import type { SelectedCompanySource } from "./select-company-source.js";

export interface ConvertedLegacyData {
  mergedCompanyId: number;
  data: {
    soft_text: string;
    pc_text: string;
    printer_text: string;
    hardware_text: string;
    virus_soft: string;
    hoshou: string;
    webupdate: string;
    internet: string;
  };
  pendingSourceData: {
    remote: string;
    calendar_area: string;
  };
}

function getText(
  row: Record<string, unknown>,
  column: string
): string {
  const value = row[column];
  return value == null ? "" : String(value).trim();
}

export function convertLegacyData(
  selected: SelectedCompanySource[]
): ConvertedLegacyData[] {
  const result: ConvertedLegacyData[] = [];

  for (const item of selected) {
    if (!item.customerRow) {
      continue;
    }

    const row = item.customerRow as Record<string, unknown>;

    result.push({
      mergedCompanyId: item.mergedId,
      data: {
        soft_text: getText(row, "Soft"),
        pc_text: getText(row, "PC"),
        printer_text: getText(row, "Printer"),
        hardware_text: getText(row, "Hardware"),
        virus_soft: getText(row, "VirusSoft"),
        hoshou: getText(row, "Hoshou"),
        webupdate: getText(row, "webupdate"),
        internet: getText(row, "Internet"),
      },
      pendingSourceData: {
        remote: getText(row, "remote"),
        calendar_area: getText(row, "calendar_area"),
      },
    });
  }

  return result;
}