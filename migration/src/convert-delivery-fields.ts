import { db } from "./firebase.js";

const defaultFields = [
  ["商品・機器名称", "text", "show_item_name"],
  ["納品日", "date", "show_delivery_date"],
  ["メーカー名", "text", "show_maker"],
  ["ソフトウェアマスター", "master", "show_software_id"],
  ["品番", "text", "show_model_number"],
  ["製造番号", "text", "show_serial_number"],
  ["保証・契約開始日", "date", "show_start_date"],
  ["保証・契約期間", "decimal", "show_years"],
  ["保証・契約終了日", "date", "show_end_date"],
  ["契約区分", "select", "show_contract_type"],
  ["料金区分", "select", "show_fee_type"],
  ["金額", "money", "show_amount"],
  ["保守あり・なし", "boolean", "show_has_maintenance"],
  ["所有区分", "select", "show_ownership"],
  ["備考", "textarea", "show_memo"],
] as const;

// 日付を日本時間の YYYY-MM-DD に変換
function toDateString(value: unknown): string | null {
  if (value == null || value === "") {
    return null;
  }

  let date: Date;

  if (value instanceof Date) {
    date = value;
  } else if (
    typeof value === "object" &&
    typeof (value as { toDate?: unknown }).toDate ===
      "function"
  ) {
    date = (value as { toDate: () => Date }).toDate();
  } else {
    date = new Date(value as string | number);
  }

  if (Number.isNaN(date.getTime())) {
    throw new Error(`日付の変換に失敗しました: ${String(value)}`);
  }

  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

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
    throw new Error("日付の変換に失敗しました。");
  }

  return `${year}-${month}-${day}`;
}

// 25項目の設定を生成
function createFieldSettings(
  data: Record<string, unknown>
) {
  const settings: Record<string, unknown> = {};

  for (let index = 0; index < 25; index++) {
    const field = defaultFields[index];

    const fieldId =
      `field_${String(index + 1).padStart(2, "0")}`;

    settings[fieldId] = {
      label: field?.[0] ?? "",
      type: field?.[1] ?? "text",
      enabled: field
        ? data[field[2]] === true
        : false,
      required: false,
      sort_no: index + 1,
      options: [],
    };
  }

  return settings;
}

// 既存の設定があるか確認
function hasExistingFields(value: unknown): boolean {
  return (
    value != null &&
    (
      typeof value !== "object" ||
      Array.isArray(value) ||
      Object.keys(value).length > 0
    )
  );
}

async function main() {
  console.log("Firestore納品データの変換を開始します。");

  const [categories, deliveries] = await Promise.all([
    db.collection("delivery_categories").get(),
    db.collection("company_deliveries").get(),
  ]);

  console.log(`納品分類: ${categories.size} 件`);
  console.log(`納品データ: ${deliveries.size} 件`);

  const batch = db.batch();

  let categoryCount = 0;
  let deliveryCount = 0;

  // 納品分類の項目設定
  for (const doc of categories.docs) {
    const data = doc.data();

    if (hasExistingFields(data.field_settings)) {
      continue;
    }

    batch.update(doc.ref, {
      field_settings: createFieldSettings(data),
    });

    categoryCount++;
  }

  // 納品データの変換
  for (const doc of deliveries.docs) {
    const data = doc.data();

    if (hasExistingFields(data.field_values)) {
      continue;
    }

    const fieldValues = {
      field_02: toDateString(data.delivery_date),
      field_07: toDateString(data.start_date),
      field_08: data.years ?? null,
      field_09: toDateString(data.end_date),
      field_12: data.amount ?? null,
      field_13: data.has_maintenance ?? null,
    };

    batch.update(doc.ref, {
      field_values: fieldValues,
    });

    deliveryCount++;
  }

  const total = categoryCount + deliveryCount;

  if (total > 500) {
    throw new Error(
      "変換対象が500件を超えています。"
    );
  }

  if (total > 0) {
    await batch.commit();
  }

  console.log("\n===== 変換結果 =====");
  console.log(`納品分類: ${categoryCount} 件`);
  console.log(`納品データ: ${deliveryCount} 件`);
  console.log(`合計: ${total} 件`);
  console.log("変換完了");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });