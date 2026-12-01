import { Timestamp } from "firebase-admin/firestore";

function getJapanDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

export function convertDate(
  value: Date | string | null | undefined
): Timestamp | null {
  if (value == null || value === "") {
    return null;
  }

  let date: Date;

  if (value instanceof Date) {
    date = value;
  } else {
    const text = value.trim();

    // 日付のみ、またはタイムゾーンのない日時は日本時間として扱う
    const localMatch = text.match(
      /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/
    );

    if (localMatch) {
      const year = Number(localMatch[1]);
      const month = Number(localMatch[2]);
      const day = Number(localMatch[3]);
      const hour = Number(localMatch[4] ?? 0);
      const minute = Number(localMatch[5] ?? 0);
      const second = Number(localMatch[6] ?? 0);

      date = new Date(
        Date.UTC(year, month - 1, day, hour - 9, minute, second)
      );
    } else {
      // Zやタイムゾーン付きの日時は実際の時刻として読み取る
      date = new Date(text);
    }
  }

  if (Number.isNaN(date.getTime())) {
    throw new Error(`日付を変換できません: ${String(value)}`);
  }

  // 日本時間の年月日・時分秒を取得
  const parts = getJapanDateParts(date);

  // 日本時間の時刻をUTCに変換してTimestamp化
  const japanDate = new Date(
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour - 9,
      parts.minute,
      parts.second
    )
  );

  return Timestamp.fromDate(japanDate);
}