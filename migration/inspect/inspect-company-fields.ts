import { customerDb, salesDb, mappingDb } from "../src/database.js";

function display(value: unknown): unknown {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" && value.length > 100) {
    return value.slice(0, 100) + "…";
  }
  return value;
}

async function main() {
  try {
    const [mappingRows] = await mappingDb.query(`
      SELECT
        id,
        merged_party_id,
        customer_source_id,
        eigyou_source_id,
        adopted_source
      FROM mapping_party_merges
      ORDER BY id
    `);

    const mappings = mappingRows as any[];

    const customerIds = mappings
      .filter((row) => row.customer_source_id !== "未選択")
      .map((row) => Number(row.customer_source_id));

    const salesIds = mappings
      .filter((row) => row.eigyou_source_id !== "未選択")
      .map((row) => Number(row.eigyou_source_id));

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

    console.log("\n===== 顧客DB・T_Kokyaku =====");

    console.table(
      mappings
        .filter((row) => row.customer_source_id !== "未選択")
        .map((mapping) => {
          const row = customers.get(String(mapping.customer_source_id));

          if (!row) {
            return {
              mapping_id: mapping.id,
              merged_party_id: mapping.merged_party_id,
              customer_id: mapping.customer_source_id,
              取得状況: "データなし",
            };
          }

          return {
            mapping_id: mapping.id,
            merged_party_id: mapping.merged_party_id,
            customer_id: row.Kokyaku_ID,
            採用元: mapping.adopted_source,
            Name: display(row.Name),
            Name2: display(row.Name2),
            Kana: display(row.Kana),
            Yubin: display(row.Yubin),
            Jusho1: display(row.Jusho1),
            Jusho2: display(row.Jusho2),
            Tel: display(row.Tel),
            Fax: display(row.Fax),
            Daihyou: display(row.Daihyou),
            PC_Tanto: display(row.PC_Tanto),
            Kounyu_YMD: row.Kounyu_YMD,
            Kounyu_YMD2: row.Kounyu_YMD2,
            Kounyu_YMD3: row.Kounyu_YMD3,
            Hoshu: display(row.Hoshu),
            Hoshu_Kingaku: row.Hoshu_Kingaku,
            Soft: display(row.Soft),
            PC: display(row.PC),
            Printer: display(row.Printer),
            Hardware: display(row.Hardware),
            Hanbaiten: display(row.Hanbaiten),
            Bikou: display(row.Bikou),
            remote: display(row.remote),
            webupdate: display(row.webupdate),
            URL: display(row.URL),
            VirusSoft: display(row.VirusSoft),
            Internet: display(row.Internet),
            Hoshou: display(row.Hoshou),
            calendar_area: display(row.calendar_area),
            calendar_suryo: row.calendar_suryo,
            touroku_date: row.touroku_date,
          };
        })
    );

    console.log("\n===== 営業DB・Kokyak =====");

    console.table(
      mappings
        .filter((row) => row.eigyou_source_id !== "未選択")
        .map((mapping) => {
          const row = sales.get(String(mapping.eigyou_source_id));

          if (!row) {
            return {
              mapping_id: mapping.id,
              merged_party_id: mapping.merged_party_id,
              eigyou_id: mapping.eigyou_source_id,
              取得状況: "データなし",
            };
          }

          return {
            mapping_id: mapping.id,
            merged_party_id: mapping.merged_party_id,
            eigyou_id: row.CD,
            採用元: mapping.adopted_source,
            Ninshou: display(row.Ninshou),
            Shatai: display(row.Shatai),
            Shitei: display(row.Shitei),
            Shinkoukai: display(row.Shinkoukai),
            Kokyaku_Name: display(row.Kokyaku_Name),
            Denwachou: display(row.Denwachou),
            Ken: display(row.Ken),
            Daihyou: display(row.Daihyou),
            Yuubin: display(row.Yuubin),
            Address1: display(row.Address1),
            Address2: display(row.Address2),
            Tel: display(row.Tel),
            Keitai: display(row.Keitai),
            Fax: display(row.Fax),
            Comment: display(row.Comment),
            Rank: display(row.Rank),
            Soft: display(row.Soft),
            B_Soft: display(row.B_Soft),
            Keiyaku_Date: display(row.Keiyaku_Date),
            Keiyaku_Nen: row.Keiyaku_Nen,
            Keiyaku_End: display(row.Keiyaku_End),
          };
        })
    );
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