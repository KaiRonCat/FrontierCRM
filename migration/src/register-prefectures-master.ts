
import { prefectures } from "../../frontend-common/src/data/prefectures.js";
import { db } from "./firebase.js";
import { postgres } from "./postgres.js";

async function registerPrefecturesMaster() {
  const snapshot = await db
    .collection("system_settings")
    .doc("common")
    .get();

  const data = snapshot.exists ? snapshot.data() : undefined;
  const settings = data?.prefecture_settings;

  const validCodes = new Set(prefectures.map((p) => p.code));

  const visibleCodes = Array.isArray(settings?.visible_codes)
    ? new Set(
        settings.visible_codes.filter((code: string) =>
          validCodes.has(code)
        )
      )
    : new Set(prefectures.map((p) => p.code));

  const savedOrder = Array.isArray(settings?.sort_order)
    ? settings.sort_order.filter((code: string) =>
        validCodes.has(code)
      )
    : [];

  const orderedCodes = [
    ...new Set(savedOrder),
    ...prefectures
      .map((p) => p.code)
      .filter((code) => !savedOrder.includes(code)),
  ];

  const sortOrderMap = new Map(
    orderedCodes.map((code, index) => [code, index + 1])
  );

  const client = await postgres.connect();

  try {
    await client.query("BEGIN");

    for (const prefecture of prefectures) {
      await client.query(
        `INSERT INTO master.prefectures
          (code, name, sort_order, visible, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (code)
         DO UPDATE SET
           name = EXCLUDED.name,
           sort_order = EXCLUDED.sort_order,
           visible = EXCLUDED.visible,
           updated_at = NOW()`,
        [
          prefecture.code,
          prefecture.name,
          sortOrderMap.get(prefecture.code),
          visibleCodes.has(prefecture.code),
        ]
      );
    }

    await client.query("COMMIT");

    console.log(
      `都道府県マスター ${prefectures.length} 件を登録しました。`
    );
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await postgres.end();
  }
}

registerPrefecturesMaster().catch((error) => {
  console.error("都道府県マスター登録エラー:", error);
  process.exitCode = 1;
});
