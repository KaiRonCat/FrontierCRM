
import { db } from "./firebase.js";
import { FieldValue } from "firebase-admin/firestore";

const softwareMaster = [
  { code: 1, maker: "フロンティア", name: "フロンティア工房", name_short: "Ｆｒ", type: "自社", purpose: "共通", sort_no: 1 },
  { code: 2, maker: "フロンティア", name: "クリエイト工房", name_short: "Ｃｒ", type: "自社", purpose: "共通", sort_no: 2 },
  { code: 3, maker: "ブロードリーフ", name: null, name_short: "ＢＬ", type: "他社", purpose: "共通", sort_no: 3 },
  { code: 4, maker: "ブロードリーフ", name: "Maintenance.c", name_short: "ＢＬ(Ｍ)", type: "他社", purpose: "共通", sort_no: 4 },
  { code: 5, maker: "ブロードリーフ", name: "Repair.c", name_short: "ＢＬ(Ｒ)", type: "他社", purpose: "共通", sort_no: 5 },
  { code: 6, maker: "タジマ", name: "一新多助", name_short: "タジマ", type: "他社", purpose: "共通", sort_no: 6 },
  { code: 7, maker: "コグニビジョン", name: "コグニセブン", name_short: "コグニ", type: "他社", purpose: "鈑金用", sort_no: 7 },
  { code: 8, maker: "プロトリオス", name: "RacroS", name_short: "プロト", type: "他社", purpose: "共通", sort_no: 8 },
  { code: 9, maker: "ＤＩＣジャパン", name: "新一等書記官", name_short: "ＤＩＣ", type: "他社", purpose: "整備用", sort_no: 9 },
  { code: 10, maker: "ＥＢＥ", name: "EBE整備システム", name_short: "ＥＢＥ", type: "他社", purpose: "共通", sort_no: 10 },
  { code: 11, maker: "セルフィー", name: "無限システム", name_short: "セルフ", type: "他社", purpose: "共通", sort_no: 11 },
  { code: 12, maker: "ネットワークシステム", name: "カードクター", name_short: "ネット", type: "他社", purpose: "共通", sort_no: 12 },
  { code: 13, maker: "トキワ技研", name: null, name_short: "トキワ", type: "他社", purpose: "共通", sort_no: 13 },
  { code: 14, maker: "ＩＣＬ", name: null, name_short: "ＩＣＬ", type: "他社", purpose: "共通", sort_no: 14 },
  { code: 15, maker: "システムワン", name: null, name_short: "Ｓ１", type: "他社", purpose: "共通", sort_no: 15 },
  { code: 16, maker: "ウィルコンピュータ", name: null, name_short: "ウィル", type: "他社", purpose: "共通", sort_no: 16 },
  { code: 17, maker: "田尻事務機", name: null, name_short: "タジリ", type: "他社", purpose: "共通", sort_no: 17 },
  { code: 18, maker: "都築電気", name: null, name_short: "都築", type: "他社", purpose: "共通", sort_no: 18 },
  { code: 19, maker: "テクノソフト九州", name: null, name_short: "テクノ", type: "他社", purpose: "共通", sort_no: 19 },
  { code: 20, maker: "ウィング", name: null, name_short: "ウィング", type: "他社", purpose: "共通", sort_no: 20 },
  { code: 21, maker: "コバック", name: null, name_short: "コバック", type: "他社", purpose: "共通", sort_no: 21 },
  { code: 22, maker: "ジョーカー", name: null, name_short: "ＪＯＣ", type: "他社", purpose: "共通", sort_no: 22 },
  { code: 23, maker: "リペア", name: null, name_short: "リペア", type: "他社", purpose: "共通", sort_no: 23 },
  { code: 24, maker: "ソフトプランナー", name: "GATCH", name_short: "ガッチ", type: "他社", purpose: "整備用", sort_no: 24 },
  { code: 25, maker: "上記以外・フリーソフト等", name: null, name_short: "その他", type: "他社", purpose: "共通", sort_no: 25 },
  { code: 26, maker: "エクセル等の簡易言語", name: null, name_short: "ＰＣ", type: "他社", purpose: "共通", sort_no: 900 },
  { code: 27, maker: "導入対象外会社", name: null, name_short: "(対外)", type: "他社", purpose: "共通", sort_no: 901 },
  { code: 28, maker: "高齢社長", name: null, name_short: "(高齢)", type: "他社", purpose: "共通", sort_no: 902 },
  { code: 29, maker: "閉鎖・廃業", name: null, name_short: "(閉鎖)", type: "他社", purpose: "共通", sort_no: 903 },
  { code: 30, maker: "未使用", name: null, name_short: "－", type: "他社", purpose: "共通", sort_no: 904 },
  { code: 31, maker: "未確認", name: null, name_short: "(未確)", type: "他社", purpose: "共通", sort_no: 906 },
];

async function main() {
  const collection = db.collection("software");
  const existing = await collection.limit(1).get();

  if (!existing.empty) {
    throw new Error("softwareコレクションに既存データがあります。登録を中止しました。");
  }

  const batch = db.batch();

  for (const item of softwareMaster) {
    const docRef = collection.doc();

    batch.set(docRef, {
      ...item,
      created_at: FieldValue.serverTimestamp(),
    });
  }

  await batch.commit();

  console.log(`softwareマスター ${softwareMaster.length} 件を登録しました。`);
}

main().catch((error) => {
  console.error("マスター登録エラー:", error);
  process.exitCode = 1;
});
