import { salesDb, mappingDb } from "../src/database.js";
import { db } from "../src/firebase.js";

async function main() {
  try {
    // 名寄せ結果から営業DBを採用した会社を取得
    const [mappingRows] = await mappingDb.query(`
      SELECT
        merged_party_id,
        eigyou_source_id,
        adopted_source
      FROM mapping_party_merges
      WHERE adopted_source = 'EIGYOU'
      ORDER BY merged_party_id
    `);

    const mappings = mappingRows as any[];

    const salesIds = mappings.map(
      (row) => Number(row.eigyou_source_id)
    );

    // 旧営業DBのソフト欄を取得
    const [salesRows] = await salesDb.query(
      `SELECT CD, Kokyaku_Name, Soft, B_Soft
       FROM Kokyak
       WHERE CD IN (?)`,
      [salesIds]
    );

    const sales = new Map(
      (salesRows as any[]).map((row) => [Number(row.CD), row])
    );

    console.log("\n===== 旧営業DBのソフト欄 =====");

    console.table(
      mappings.map((mapping) => {
        const row = sales.get(Number(mapping.eigyou_source_id));

        return {
          merged_party_id: mapping.merged_party_id,
          会社名: row?.Kokyaku_Name ?? "",
          Soft: row?.Soft ?? "",
          B_Soft: row?.B_Soft ?? "",
        };
      })
    );

    // Firestoreのソフトウェアマスターを取得
    const snapshot = await db.collection("software").get();

    console.log("\n===== Firestore software マスター =====");

    console.table(
      snapshot.docs.map((doc) => {
        const data = doc.data();

        return {
          document_id: doc.id,
          code: data.code,
          maker: data.maker,
          name_short: data.name_short,
          type: data.type,
          purpose: data.purpose,
          sort_no: data.sort_no,
        };
      })
    );

    console.log("\n===== 取得件数 =====");
    console.log("旧営業DB:", (salesRows as any[]).length);
    console.log("Firestore software:", snapshot.size);
  } finally {
    await salesDb.end();
    await mappingDb.end();
  }
}

main().catch((error) => {
  console.error("ソフトウェア照合確認エラー:", error);
  process.exitCode = 1;
});