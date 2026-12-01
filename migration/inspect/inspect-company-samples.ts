import { customerDb, salesDb, mappingDb } from "../src/database.js";

function short(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = Buffer.isBuffer(value)
    ? [...value].map((byte) => byte.toString(16).padStart(2, "0")).join(" ")
    : String(value);

  return text.length > 40 ? text.slice(0, 40) + "…" : text;
}

async function main() {
  try {
    const [mappingRows] = await mappingDb.query(`
      SELECT
        merged_party_id,
        customer_source_id,
        eigyou_source_id,
        adopted_source
      FROM mapping_party_merges
      ORDER BY id
    `);

    const mappings = mappingRows as any[];

    const customerMappings = mappings.filter(
      (row) => row.adopted_source === "KOKYAKU"
    );

    const salesMappings = mappings.filter(
      (row) => row.adopted_source === "EIGYOU"
    );

    const customerIds = customerMappings.map(
      (row) => Number(row.customer_source_id)
    );

    const salesIds = salesMappings.map(
      (row) => Number(row.eigyou_source_id)
    );

    const [customerRows] = await customerDb.query(
      `SELECT
        Kokyaku_ID, Name, Name2, Kana,
        Yubin, Jusho1, Jusho2, Tel, Fax,
        Daihyou, PC_Tanto,
        Kounyu_YMD, Kounyu_YMD2, Kounyu_YMD3,
        Hoshu, Hoshu_Kingaku,
        Soft, PC, Printer, Hardware,
        Hanbaiten, Bikou, remote, webupdate,
        URL, VirusSoft, Internet, Hoshou,
        calendar_area, calendar_suryo, touroku_date
      FROM T_Kokyaku
      WHERE Kokyaku_ID IN (?)`,
      [customerIds]
    );

    const [salesRows] = await salesDb.query(
      `SELECT
        CD, Ninshou, Shatai, Shitei, Shinkoukai,
        Kokyaku_Name, Denwachou, Ken,
        Daihyou, Yuubin, Address1, Address2,
        Tel, Keitai, Fax, Comment, Rank,
        Soft, B_Soft,
        Keiyaku_Date, Keiyaku_Nen, Keiyaku_End
      FROM Kokyak
      WHERE CD IN (?)`,
      [salesIds]
    );

    const customers = new Map(
      (customerRows as any[]).map((row) => [String(row.Kokyaku_ID), row])
    );

    const sales = new Map(
      (salesRows as any[]).map((row) => [String(row.CD), row])
    );

    console.log("\n===== 採用元：顧客DB（KOKYAKU） =====");

    console.table(
      customerMappings.map((mapping) => {
        const row = customers.get(String(mapping.customer_source_id));

        if (!row) {
          return {
            merged_party_id: mapping.merged_party_id,
            取得状況: "データなし",
          };
        }

        return {
          merged_party_id: mapping.merged_party_id,
          会社名: short(row.Name),
          会社名2: short(row.Name2),
          カナ: short(row.Kana),
          郵便番号: row.Yubin,
          住所1: short(row.Jusho1),
          住所2: short(row.Jusho2),
          電話: row.Tel,
          FAX: row.Fax,
          代表者: short(row.Daihyou),
          PC担当: short(row.PC_Tanto),
          購入日: row.Kounyu_YMD,
          整備ソフト開始: row.Kounyu_YMD2,
          整備ソフト終了: row.Kounyu_YMD3,
          保守: short(row.Hoshu),
          保守金額: row.Hoshu_Kingaku,
          ソフト: short(row.Soft),
          PC情報: short(row.PC),
          プリンター: short(row.Printer),
          ハード情報: short(row.Hardware),
          販売店: short(row.Hanbaiten),
          備考: short(row.Bikou),
          リモート: short(row.remote),
          Web更新: row.webupdate,
          URL: row.URL,
          ウイルスソフト: short(row.VirusSoft),
          インターネット: short(row.Internet),
          保証: short(row.Hoshou),
          カレンダー地区: row.calendar_area,
          カレンダー数量: row.calendar_suryo,
          登録日: row.touroku_date,
        };
      })
    );

    console.log("\n===== 採用元：営業DB（EIGYOU） =====");

    console.table(
      salesMappings.map((mapping) => {
        const row = sales.get(String(mapping.eigyou_source_id));

        if (!row) {
          return {
            merged_party_id: mapping.merged_party_id,
            取得状況: "データなし",
          };
        }

        return {
          merged_party_id: mapping.merged_party_id,
          会社名: short(row.Kokyaku_Name),
          認証工場: row.Ninshou,
          車体整備: row.Shatai,
          指定工場: row.Shitei,
          新興会: row.Shinkoukai,
          電話帳: row.Denwachou,
          都道府県: row.Ken,
          代表者: short(row.Daihyou),
          郵便番号: row.Yuubin,
          住所: short(row.Address1),
          旧住所: short(row.Address2),
          電話: row.Tel,
          携帯: row.Keitai,
          FAX: row.Fax,
          備考: short(row.Comment),
          ランク: row.Rank,
          整備ソフト: row.Soft,
          鈑金ソフト: row.B_Soft,
          契約開始: row.Keiyaku_Date,
          契約年数: row.Keiyaku_Nen,
          契約終了: row.Keiyaku_End,
        };
      })
    );

    console.log("\n===== 取得件数 =====");
    console.log("KOKYAKU:", (customerRows as any[]).length, "/", customerMappings.length);
    console.log("EIGYOU:", (salesRows as any[]).length, "/", salesMappings.length);
  } finally {
    await customerDb.end();
    await salesDb.end();
    await mappingDb.end();
  }
}

main().catch((error) => {
  console.error("会社項目確認エラー:", error);
  process.exitCode = 1;
});