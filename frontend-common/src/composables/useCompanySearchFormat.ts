import type { Ref } from "vue";

export function useCompanySearchFormat(
  softwareNames: Ref<Map<string, string>>
) {
  // 数値のゼロ埋め
  function padNumber(value: number): string {
    return String(value).padStart(2, "0");
  }

  // 郵便番号の表示形式
  function formatPostalCode(value: unknown): string {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return "－";
    }

    const postalCode = String(value).trim();

    // 既にハイフンがある場合はそのまま
    if (postalCode.includes("-")) {
      return postalCode;
    }

    // ハイフンなしの7桁を3桁-4桁に変換
    if (/^\d{7}$/.test(postalCode)) {
      return `${postalCode.slice(0, 3)}-${postalCode.slice(3)}`;
    }

    return postalCode;
  }

  // 日付の表示形式
  function formatDate(
    value: unknown,
    showDay: boolean
  ): string {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return "－";
    }

    let date: Date;

    if (value instanceof Date) {
      date = value;
    } else if (typeof value === "object") {
      const item = value as Record<string, unknown>;

      if (typeof item.toDate === "function") {
        date = (item.toDate as () => Date)();
      } else {
        const seconds =
          typeof item._seconds === "number"
            ? item._seconds
            : typeof item.seconds === "number"
              ? item.seconds
              : null;

        if (seconds === null) return "－";

        date = new Date(seconds * 1000);
      }
    } else if (typeof value === "string") {
      const trimmed = value.trim();

      if (!trimmed) return "－";

      const yearMonth = trimmed.match(
        /^(\d{4})[-/](\d{1,2})$/
      );

      if (yearMonth) {
        return `${yearMonth[1]}/${padNumber(
          Number(yearMonth[2])
        )}`;
      }

      const yearMonthDay = trimmed.match(
        /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/
      );

      if (yearMonthDay) {
        const result =
          `${yearMonthDay[1]}/${padNumber(
            Number(yearMonthDay[2])
          )}`;

        return showDay
          ? `${result}/${padNumber(
              Number(yearMonthDay[3])
            )}`
          : result;
      }

      date = new Date(trimmed);
    } else {
      return "－";
    }

    if (Number.isNaN(date.getTime())) {
      return "－";
    }

    const year = date.getFullYear();
    const month = padNumber(date.getMonth() + 1);

    if (!showDay) {
      return `${year}/${month}`;
    }

    return `${year}/${month}/${padNumber(date.getDate())}`;
  }

  // 一覧セルの表示形式
  function formatCell(
    value: unknown,
    key: string
  ): string {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return "－";
    }

    // ソフト契約年数
    if (key === "software_years") {
      const years = Number(value);

      return Number.isFinite(years)
        ? String(Math.trunc(years))
        : String(value);
    }

    // 郵便番号
    if (key === "postal_code") {
      return formatPostalCode(value);
    }

    // ソフトIDを略称に変換
    if (
      key === "software_id" ||
      key === "b_software_id"
    ) {
      return (
        softwareNames.value.get(String(value)) ?? "－"
      );
    }

    // ソフト契約開始・終了年月
    if (
      key === "software_start_date" ||
      key === "software_end_date"
    ) {
      return formatDate(value, false);
    }

    // Date型
    if (value instanceof Date) {
      return value.toLocaleString("ja-JP");
    }

    // Firestore Timestamp・オブジェクト
    if (typeof value === "object") {
      const item = value as Record<string, unknown>;

      if (typeof item.toDate === "function") {
        return (
          item.toDate as () => Date
        )().toLocaleString("ja-JP");
      }

      return JSON.stringify(value) ?? "－";
    }

    return String(value);
  }

  return {
    formatPostalCode,
    formatDate,
    formatCell,
  };
}
