import { reactive } from "vue";

import type {
  CustomerInfoUpdate,
} from "../data/adminApi";

export type CustomerGroup =
  | "contacts"
  | "deliveries"
  | "legacyRecords"
  | "company";

export type CustomerValue =
  | string
  | boolean
  | null;

type FieldChanges =
  Map<string, CustomerValue>;

type RecordChanges =
  Map<string, FieldChanges>;

type GroupChanges =
  Map<CustomerGroup, RecordChanges>;

export const customerChanges = reactive(
  new Map<string, GroupChanges>()
);

// 入力値の正規化
export function normalizeCustomerValue(
  value: unknown
): CustomerValue {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  if (typeof value === "boolean") {
    return value;
  }

  return String(value);
}

// 日付の正規化
export function normalizeCustomerDate(
  value: unknown
): string | null {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return value;
  }

  let date: Date;

  if (value instanceof Date) {
    date = value;
  } else if (
    typeof value === "string" ||
    typeof value === "number"
  ) {
    date = new Date(value);
  } else if (
    typeof value === "object"
  ) {
    const timestamp = value as {
      toDate?: () => Date;
      seconds?: number;
      _seconds?: number;
    };

    if (
      typeof timestamp.toDate === "function"
    ) {
      date = timestamp.toDate();
    } else {
      const seconds =
        timestamp.seconds ??
        timestamp._seconds;

      if (
        typeof seconds !== "number"
      ) {
        return null;
      }

      date = new Date(seconds * 1000);
    }
  } else {
    return null;
  }

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const parts = new Intl.DateTimeFormat(
    "ja-JP",
    {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).formatToParts(date);

  const year = parts.find(
    (part) => part.type === "year"
  )?.value;

  const month = parts.find(
    (part) => part.type === "month"
  )?.value;

  const day = parts.find(
    (part) => part.type === "day"
  )?.value;

  if (!year || !month || !day) {
    return null;
  }

  return `${year}-${month}-${day}`;
}

// 顧客情報の変更を保持
export function updateCustomerField(
  companyId: string,
  group: CustomerGroup,
  recordId: string,
  field: string,
  originalValue: unknown,
  newValue: unknown
): void {
  // 新規納品明細の取り消し
  if (
    group === "deliveries" &&
    field === "__cancel__"
  ) {
    if (!recordId.startsWith("new-")) {
      return;
    }

    const groups =
      customerChanges.get(companyId);

    const records =
      groups?.get("deliveries");

    records?.delete(recordId);

    if (records?.size === 0) {
      groups?.delete("deliveries");
    }

    if (groups?.size === 0) {
      customerChanges.delete(companyId);
    }

    return;
  }

  const original =
    normalizeCustomerValue(originalValue);

  const current =
    normalizeCustomerValue(newValue);

  let groups =
    customerChanges.get(companyId);

  // 元の値に戻された場合
  if (original === current) {
    const records =
      groups?.get(group);

    const fields =
      records?.get(recordId);

    fields?.delete(field);

    if (fields?.size === 0) {
      records?.delete(recordId);
    }

    if (records?.size === 0) {
      groups?.delete(group);
    }

    if (groups?.size === 0) {
      customerChanges.delete(companyId);
    }

    return;
  }

  // 会社単位の変更情報
  if (!groups) {
    customerChanges.set(
      companyId,
      new Map<CustomerGroup, RecordChanges>()
    );

    groups =
      customerChanges.get(companyId)!;
  }

  // グループ単位の変更情報
  let records = groups.get(group);

  if (!records) {
    groups.set(
      group,
      new Map<string, FieldChanges>()
    );

    records = groups.get(group)!;
  }

  // レコード単位の変更情報
  let fields = records.get(recordId);

  if (!fields) {
    records.set(
      recordId,
      new Map<string, CustomerValue>()
    );

    fields = records.get(recordId)!;
  }

  fields.set(field, current);
}

// 編集中の値を取得
export function getCustomerField(
  companyId: string,
  group: CustomerGroup,
  recordId: string,
  field: string,
  originalValue: unknown
): CustomerValue {
  const fields = customerChanges
    .get(companyId)
    ?.get(group)
    ?.get(recordId);

  if (fields?.has(field)) {
    return fields.get(field) ?? null;
  }

  return normalizeCustomerValue(
    originalValue
  );
}

// 変更の有無
export function hasCustomerChanges(
  companyId: string
): boolean {
  return (
    (customerChanges.get(companyId)?.size ?? 0) > 0
  );
}

// 保存用データを取得
export function getCustomerChanges(
  companyId: string
): CustomerInfoUpdate & {
  customer_note?: string | null;
} {
  const result: CustomerInfoUpdate & {
    customer_note?: string | null;
  } = {};

  const groups =
    customerChanges.get(companyId);

  if (!groups) {
    return result;
  }

  for (const [group, records] of groups) {
    // 顧客側の備考
    if (group === "company") {
      const fields =
        records.get(companyId);

      if (fields?.has("customer_note")) {
        const value =
          fields.get("customer_note");

        result.customer_note =
          value === null ||
          value === undefined
            ? null
            : String(value);
      }

      continue;
    }

    const items: {
      id: string;
      fields: Record<string, CustomerValue>;
    }[] = [];

    for (const [id, fields] of records) {
      if (fields.size === 0) {
        continue;
      }

      items.push({
        id,
        fields: Object.fromEntries(fields),
      });
    }

    if (items.length > 0) {
      result[group] = items;
    }
  }

  return result;
}

// 保存待ちの新規納品明細IDを取得
export function getNewDeliveryIds(
  companyId: string
): string[] {
  const records = customerChanges
    .get(companyId)
    ?.get("deliveries");

  if (!records) {
    return [];
  }

  return Array.from(records.keys()).filter(
    (id) => id.startsWith("new-")
  );
}

// 保存完了・編集取り消し
export function clearCustomerChanges(
  companyId: string
): void {
  customerChanges.delete(companyId);
}
