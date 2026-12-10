import type { RowDataPacket } from "mysql2";
import {
  customerDb,
  salesDb,
  mappingDb,
} from "../database.js";

async function main(): Promise<void> {
  try {
    const [counts] = await salesDb.query<RowDataPacket[]>(`
      SELECT COUNT(*) AS total
      FROM Kokyak
    `);

    console.log("\n===== 営業DB 全会社件数 =====");
    console.table(counts);

    const columns = [
      "Ken",
      "Search_Area",
      "Rank",
      "Soft",
      "B_Soft",
    ];

    for (const column of columns) {
      const [rows] = await salesDb.query<RowDataPacket[]>(`
        SELECT
          ${column} AS name,
          COUNT(*) AS count
        FROM Kokyak
        GROUP BY ${column}
        ORDER BY ${column}
      `);

      console.log(`\n===== ${column} =====`);
      console.table(rows);
    }
  } finally {
    await Promise.all([
      customerDb.end(),
      salesDb.end(),
      mappingDb.end(),
    ]);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});