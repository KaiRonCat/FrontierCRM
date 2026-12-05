
import { customerDb, salesDb } from "../database.js";

export interface OfficeNotice {
  office: string;
  text: string;
}

const officeMapping: Record<number, string> = {
  1: "熊本営業所",
  2: "宮崎営業所",
  3: "鹿児島営業所",
};

export async function convertOfficeNotices(): Promise<OfficeNotice[]> {
  const [customerRows] = await customerDb.query(
    "SELECT memoID, Memo FROM T_Memo ORDER BY memoID"
  );

  const [salesRows] = await salesDb.query(
    "SELECT CD, Text FROM Memo ORDER BY CD"
  );

  const notices: OfficeNotice[] = [];

  for (const row of customerRows as {
    memoID: number;
    Memo: string | null;
  }[]) {
    const office = officeMapping[row.memoID];

    if (!office) {
      throw new Error(`未定義のmemoIDです: ${row.memoID}`);
    }

    if (row.Memo !== null) {
      notices.push({
        office,
        text: row.Memo,
      });
    }
  }

  for (const row of salesRows as {
    CD: number;
    Text: string | null;
  }[]) {
    if (row.Text !== null) {
      notices.push({
        office: "営業全体",
        text: row.Text,
      });
    }
  }

  return notices;
}
