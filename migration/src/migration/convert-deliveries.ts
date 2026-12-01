import type { SelectedCompanySource } from "./select-company-source.js";
import { convertDate } from "./convert-date.js";

export type DeliveryCategory = "bodywork" | "repair";

export interface ConvertedDelivery {
  mergedCompanyId: number;
  softwareSourceName: string;
  category: DeliveryCategory;
  deliveryDate: ReturnType<typeof convertDate>;
  startDate: ReturnType<typeof convertDate>;
  endDate: ReturnType<typeof convertDate>;
  years: number | null;
  hasMaintenance: boolean | null;
  amount: number | null;
}

function getDate(value: unknown): ReturnType<typeof convertDate> {
  if (value instanceof Date || typeof value === "string") {
    return convertDate(value);
  }
  return null;
}

function getNumber(value: unknown): number | null {
  if (value == null || value === "") {
    return null;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function getMaintenanceFlag(value: unknown): boolean | null {
  if (value == null) {
    return null;
  }

  if (Buffer.isBuffer(value)) {
    return value.length > 0 ? value[0] === 1 : null;
  }

  if (typeof value === "boolean") {
    return value;
  }

  const text = String(value).trim();

  if (text === "1" || text === "有" || text.toLowerCase() === "true") {
    return true;
  }

  if (text === "0" || text === "無" || text.toLowerCase() === "false") {
    return false;
  }

  return null;
}

export function convertDeliveries(
  selected: SelectedCompanySource[]
): ConvertedDelivery[] {
  const result: ConvertedDelivery[] = [];

  for (const item of selected) {
    const row = item.customerRow as Record<string, unknown> | null;

    if (!row) {
      continue;
    }

    const deliveryDate = getDate(row["Kounyu_YMD"]);
    const startDate = getDate(row["Kounyu_YMD2"]);
    const endDate = getDate(row["Kounyu_YMD3"]);

    if (deliveryDate || startDate || endDate) {
      result.push({
        mergedCompanyId: item.mergedId,
        softwareSourceName: "整備ソフト",
        category: "repair",
        deliveryDate,
        startDate,
        endDate,
        years: null,
        hasMaintenance: getMaintenanceFlag(row["Hoshu"]),
        amount: getNumber(row["Hoshu_Kingaku"]),
      });
    }
  }

  return result;
}