
import type { RowDataPacket } from "mysql2";
import type { SourceVisits } from "./load-source-visits.js";
import type { CompanyMapping } from "./build-company-mapping.js";
import type { MigrationUser } from "./load-users.js";
import {
  resolveUser,
  getTargetUserName,
} from "./resolve-user.js";
import { convertDate } from "./convert-date.js";

export interface ConvertedVisit {
  mergedCompanyId: number;
  historyType: "sales" | "customer";
  date: NonNullable<ReturnType<typeof convertDate>>;
  title: string;
  category: string;
  content: string;
  userId: string;
  userName: string;
  createdAt: NonNullable<ReturnType<typeof convertDate>>;
}

export interface VisitConversionResult {
  visits: ConvertedVisit[];
  errors: string[];
}

function getText(
  row: RowDataPacket,
  column: string
): string {
  const value = row[column];

  return value == null ? "" : String(value).trim();
}

function normalizeInquiry(value: string): string {
  return value === "請求無し" ? "" : value;
}

export function convertVisits(
  sourceVisits: SourceVisits,
  companyMapping: CompanyMapping,
  users: MigrationUser[]
): VisitConversionResult {
  const visits: ConvertedVisit[] = [];
  const errors: string[] = [];

  function convertRows(
    rows: RowDataPacket[],
    source: "sales" | "customer"
  ) {
    for (const row of rows) {
      const oldCompanyId =
        source === "sales"
          ? getText(row, "Kokyak_CD")
          : getText(row, "Kokyaku_ID");

      const mergedCompanyId =
        source === "sales"
          ? companyMapping.salesIdToMergedId.get(oldCompanyId)
          : companyMapping.customerIdToMergedId.get(oldCompanyId);

      if (mergedCompanyId === undefined) {
        errors.push(
          `${source}訪問履歴：旧会社ID ${oldCompanyId} の名寄せ結果がありません。`
        );
        continue;
      }

      const rawDate =
        source === "sales"
          ? row["Houmon_Date"]
          : row["Houmon_YMD"];

      const date = convertDate(
        rawDate instanceof Date || typeof rawDate === "string"
          ? rawDate
          : rawDate == null
            ? null
            : String(rawDate)
      );

      if (!date) {
        errors.push(
          `${source}訪問履歴：旧会社ID ${oldCompanyId} の訪問日がありません。`
        );
        continue;
      }

      const sourceName = getText(row, "Tanto");
      const targetName = getTargetUserName(sourceName, source);
      const user = resolveUser(sourceName, source, users);

      visits.push({
        mergedCompanyId,
        historyType: source,
        date,
        title:
          source === "customer"
            ? getText(row, "Bunrui")
            : "",
        category:
          source === "customer"
            ? normalizeInquiry(getText(row, "Seikyu"))
            : "",
        content: getText(row, "Naiyou"),
        userId: user?.id ?? "",
        userName: user?.name ?? targetName ?? "",
        createdAt: date,
      });
    }
  }

  convertRows(sourceVisits.salesVisits, "sales");
  convertRows(sourceVisits.customerVisits, "customer");

  return { visits, errors };
}
