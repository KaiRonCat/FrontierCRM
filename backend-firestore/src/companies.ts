import { Router, type Request, type Response } from "express";
import { adminDb } from "@frontier/firebase-auth";
import { requireAuth } from "./admin-auth.js";

const router = Router();

function isActive(data: Record<string, unknown>): boolean {
  return (
    data.deleted_at === null ||
    data.deleted_at === undefined ||
    data.deleted_at === ""
  );
}

// 都道府県一覧
const prefectureNames = [
  "北海道",
  "青森県",
  "岩手県",
  "宮城県",
  "秋田県",
  "山形県",
  "福島県",
  "茨城県",
  "栃木県",
  "群馬県",
  "埼玉県",
  "千葉県",
  "東京都",
  "神奈川県",
  "新潟県",
  "富山県",
  "石川県",
  "福井県",
  "山梨県",
  "長野県",
  "岐阜県",
  "静岡県",
  "愛知県",
  "三重県",
  "滋賀県",
  "京都府",
  "大阪府",
  "兵庫県",
  "奈良県",
  "和歌山県",
  "鳥取県",
  "島根県",
  "岡山県",
  "広島県",
  "山口県",
  "徳島県",
  "香川県",
  "愛媛県",
  "高知県",
  "福岡県",
  "佐賀県",
  "長崎県",
  "熊本県",
  "大分県",
  "宮崎県",
  "鹿児島県",
  "沖縄県",
];

const prefectures = prefectureNames.map(
  (name, index) => ({
    code: String(index + 1).padStart(2, "0"),
    name,
  })
);

// 会社一覧・検索用マスター
router.get("/", requireAuth, async (_req: Request, res: Response) => {
  try {
    const [
      companySnapshot,
      softwareSnapshot,
      areaSnapshot,
      settingsSnapshot,
    ] = await Promise.all([
      adminDb.collection("companies").get(),
      adminDb.collection("software").get(),
      adminDb.collection("sales_areas").get(),
      adminDb
        .collection("system_settings")
        .doc("common")
        .get(),
    ]);

    const companies = companySnapshot.docs
      .filter((document) => isActive(document.data()))
      .map((document) => ({
        ...document.data(),
        id: document.id,
      }));

    const software = softwareSnapshot.docs
      .filter((document) => isActive(document.data()))
      .map((document) => ({
        ...document.data(),
        id: document.id,
      }));

    // 都道府県の表示設定・並び順
    const settings =
      settingsSnapshot.data()?.prefecture_settings;

    const visibleCodes: string[] =
      Array.isArray(settings?.visible_codes)
        ? settings.visible_codes
        : prefectures.map((item) => item.code);

    const savedOrder: string[] =
      Array.isArray(settings?.sort_order)
        ? settings.sort_order
        : [];

    const validCodes = new Set(
      prefectures.map((item) => item.code)
    );

    const order = [
      ...new Set([
        ...savedOrder.filter(
          (code) => validCodes.has(code)
        ),
        ...prefectures.map((item) => item.code),
      ]),
    ];

    const prefectureRows = prefectures
      .map((item) => ({
        code: item.code,
        name: item.name,
        visible: visibleCodes.includes(item.code),
        sort_order: order.indexOf(item.code),
      }))
      .sort((a, b) => a.sort_order - b.sort_order);

    // 営業エリア一覧
    const areas = areaSnapshot.docs
      .map((document) => {
        const data = document.data();

        return {
          id: document.id,
          prefecture_code: String(
            data.prefecture_code ?? ""
          ),
          name: String(data.name ?? ""),
          enabled: data.enabled === true,
          sort_order: Number(data.sort_order ?? 0),
        };
      })
      .sort(
        (a, b) =>
          a.prefecture_code.localeCompare(
            b.prefecture_code
          ) ||
          a.sort_order - b.sort_order ||
          a.id.localeCompare(b.id)
      );

    res.json({
      companies,
      software,
      prefectures: prefectureRows,
      areas,
    });
  } catch (error) {
    console.error("Company list error:", error);

    res.status(500).json({
      error: "顧客一覧を取得できませんでした。",
    });
  }
});

// ユーザー別会社検索設定取得
router.get(
  "/search-settings",
  requireAuth,
  async (_req: Request, res: Response) => {
    try {
      const snapshot = await adminDb
        .collection("user_settings")
        .where("user_id", "==", res.locals.userId)
        .limit(1)
        .get();

      res.json({
        settings:
          snapshot.docs[0]?.data()?.last_filters
            ?.company_search ?? {},
      });
    } catch (error) {
      console.error(
        "Company search settings load error:",
        error
      );

      res.status(500).json({
        error: "会社検索設定を取得できませんでした。",
      });
    }
  }
);

// ユーザー別会社検索設定保存
router.put(
  "/search-settings",
  requireAuth,
  async (req: Request, res: Response) => {
    const { settings } = req.body ?? {};

    if (
      !settings ||
      typeof settings !== "object" ||
      Array.isArray(settings)
    ) {
      res.status(400).json({
        error: "会社検索設定が不正です。",
      });
      return;
    }

    try {
      const normalizedSettings = {
        keyword:
          typeof settings.keyword === "string"
            ? settings.keyword
            : "",
        pref_code:
          typeof settings.pref_code === "string"
            ? settings.pref_code
            : "",
        sales_area_id:
          typeof settings.sales_area_id === "string"
            ? settings.sales_area_id
            : "",
        chiku_name:
          typeof settings.chiku_name === "string"
            ? settings.chiku_name 
            : "",
        rank:
          typeof settings.rank === "string"
            ? settings.rank
            : "",
        software_id:
          typeof settings.software_id === "string"
            ? settings.software_id
            : "",
        b_software_id:
          typeof settings.b_software_id === "string"
            ? settings.b_software_id
            : "",
        contract_end_month:
          typeof settings.contract_end_month === "string" &&
          /^\d{4}-(0[1-9]|1[0-2])$/.test(
            settings.contract_end_month
          )
            ? settings.contract_end_month
            : "",
        pinned: settings.pinned === true,
      };

      const collection =
        adminDb.collection("user_settings");

      const userId = res.locals.userId;

      await adminDb.runTransaction(
        async (transaction) => {
          const snapshot = await transaction.get(
            collection
              .where("user_id", "==", userId)
              .limit(1)
          );

          if (snapshot.empty) {
            transaction.set(collection.doc(), {
              user_id: userId,
              layout_json: {},
              last_filters: {
                company_search: normalizedSettings,
              },
              last_tabs: {},
              updated_at: new Date(),
            });

            return;
          }

          const settingsDoc = snapshot.docs[0];

          if (!settingsDoc) {
            throw new Error(
              "User settings document not found."
            );
          }

          transaction.update(settingsDoc.ref, {
            "last_filters.company_search":
              normalizedSettings,
            updated_at: new Date(),
          });
        }
      );

      res.json({ success: true });
    } catch (error) {
      console.error(
        "Company search settings save error:",
        error
      );

      res.status(500).json({
        error: "会社検索設定を保存できませんでした。",
      });
    }
  }
);

// 会社詳細関連情報
router.get("/:companyId", requireAuth, async (req: Request, res: Response) => {
  const companyId = req.params.companyId;

  if (
    typeof companyId !== "string" ||
    companyId.trim() === "" ||
    companyId.includes("/")
  ) {
    res.status(400).json({
      error: "会社IDが正しくありません。",
    });
    return;
  }

  try {
    const companyDocument = await adminDb
      .collection("companies")
      .doc(companyId)
      .get();

    const companyData = companyDocument.data();

    if (
      !companyDocument.exists ||
      !companyData ||
      !isActive(companyData)
    ) {
      res.status(404).json({
        error: "会社情報が見つかりません。",
      });
      return;
    }

    const [
      contactSnapshot,
      deliverySnapshot,
      categorySnapshot,
      legacySnapshot,
      visitSnapshot,
    ] = await Promise.all([
      adminDb
        .collection("company_contacts")
        .where("company_id", "==", companyId)
        .get(),

      adminDb
        .collection("company_deliveries")
        .where("company_id", "==", companyId)
        .get(),

      adminDb
        .collection("delivery_categories")
        .get(),

      adminDb
        .collection("company_legacy_data")
        .where("company_id", "==", companyId)
        .get(),

      adminDb
        .collection("visit_history")
        .where("company_id", "==", companyId)
        .get(),
    ]);

    const company = {
      ...companyData,
      id: companyDocument.id,
    };

    const contacts = contactSnapshot.docs.map((document) => ({
      ...document.data(),
      id: document.id,
    }));

    const deliveries = deliverySnapshot.docs
      .filter((document) => isActive(document.data()))
      .map((document) => ({
        ...document.data(),
        id: document.id,
      }));

    const deliveryCategories = categorySnapshot.docs
      .filter((document) => isActive(document.data()))
      .map((document) => ({
        ...document.data(),
        id: document.id,
      }));

    const legacyRecords = legacySnapshot.docs.map((document) => {
      const data = document.data();

      return {
        ...data,
        id: document.id,
        hoshou: data.hoshou ?? data.houshou ?? null,
      };
    });

    const visits = visitSnapshot.docs
      .filter((document) => isActive(document.data()))
      .map((document) => ({
        ...document.data(),
        id: document.id,
      }));

    res.json({
      company,
      contacts,
      deliveries,
      deliveryCategories,
      legacyRecords,
      visits,
    });
  } catch (error) {
    console.error("Company detail error:", error);

    res.status(500).json({
      error: "会社詳細情報を取得できませんでした。",
    });
  }
});

export default router;