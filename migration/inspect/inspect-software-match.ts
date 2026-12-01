
import { salesDb, mappingDb } from "../src/database.js";
import { db } from "../src/firebase.js";

function matchName(rawValue: unknown): string | null {
  const raw = String(rawValue ?? "").trim();

  if (!raw) return null;

  // 旧DBの表記をマスターの表記に変換
  const aliases: Record<string, string> = {
    "BL(W)": "ＢＬ(Ｍ)",
    "※": "Ｆｒ",
  };

  return aliases[raw] ?? raw;
}

async function main() {
  try {
    const [mappingRows] = await mappingDb.query(`
      SELECT merged_party_id, eigyou_source_id
      FROM mapping_party_merges
      WHERE adopted_source = 'EIGYOU'
      ORDER BY merged_party_id
    `);

    const mappings = mappingRows as any[];
    const salesIds = mappings.map((row) => Number(row.eigyou_source_id));

    const [salesRows] = await salesDb.query(
      `SELECT CD, Kokyaku_Name, Soft, B_Soft
       FROM Kokyak
       WHERE CD IN (?)`,
      [salesIds]
    );

    const sales = new Map(
      (salesRows as any[]).map((row) => [Number(row.CD), row])
    );

    const masterSnapshot = await db.collection("software").get();

    const masterByName = new Map<string, any>();

    for (const doc of masterSnapshot.docs) {
      const data = doc.data();
      const name = String(data.name_short ?? "").trim();

      masterByName.set(name, {
        document_id: doc.id,
        code: data.code,
        maker: data.maker,
        name_short: data.name_short,
      });
    }

    const results: any[] = [];

    for (const mapping of mappings) {
      const company = sales.get(Number(mapping.eigyou_source_id));

      if (!company) continue;

      for (const field of ["Soft", "B_Soft"] as const) {
        const raw = String(company[field] ?? "").trim();

        if (!raw) {
          results.push({
            merged_party_id: mapping.merged_party_id,
            会社名: company.Kokyaku_Name,
            項目: field,
            旧DBの値: "",
            照合結果: "未入力",
            code: null,
            name_short: null,
            document_id: null,
          });
          continue;
        }

        const targetName = matchName(raw);
        const master = targetName
          ? masterByName.get(targetName)
          : undefined;

        results.push({
          merged_party_id: mapping.merged_party_id,
          会社名: company.Kokyaku_Name,
          項目: field,
          旧DBの値: raw,
          照合結果: master ? "一致" : "未一致",
          code: master?.code ?? null,
          name_short: master?.name_short ?? targetName,
          document_id: master?.document_id ?? null,
        });
      }
    }

    console.log("\n===== 旧営業DBとFirestoreマスターの照合 =====");
    console.table(results);

    console.log("\n===== 照合件数 =====");
    console.log("対象項目:", results.length);
    console.log("一致:", results.filter((row) => row.照合結果 === "一致").length);
    console.log("未一致:", results.filter((row) => row.照合結果 === "未一致").length);
    console.log("未入力:", results.filter((row) => row.照合結果 === "未入力").length);
  } finally {
    await salesDb.end();
    await mappingDb.end();
  }
}

main().catch((error) => {
  console.error("ソフトウェア照合エラー:", error);
  process.exitCode = 1;
});
