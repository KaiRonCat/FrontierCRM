import { Router, Request, Response } from "express";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@frontier/firebase-auth";
import { requireAdmin } from "./admin-auth.js";

const router = Router();

router.use(requireAdmin);

const areasRef = adminDb.collection("sales_areas");
const citiesRef = adminDb.collection("cities");
const usersRef = adminDb.collection("users");
const companiesRef = adminDb.collection("companies");
const settingsRef = adminDb
  .collection("system_settings")
  .doc("common");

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

// 営業地区・都道府県・市区町村・担当者を取得
router.get("/", async (_req: Request, res: Response) => {
  try {
    const [
      areaSnapshot,
      citySnapshot,
      staffSnapshot,
      settingsSnapshot,
    ] = await Promise.all([
      areasRef.get(),
      citiesRef.get(),
      usersRef.get(),
      settingsRef.get(),
    ]);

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

    const areas = areaSnapshot.docs.map((item) => {
      const data = item.data();

      return {
        id: item.id,
        prefecture_code: data.prefecture_code ?? "",
        name: data.name ?? "",
        memo: data.memo ?? null,
        enabled: data.enabled === true,
        sort_order: data.sort_order ?? 0,
      };
    });

    const cities = citySnapshot.docs.map((item) => {
      const data = item.data();

      return {
        id: item.id,
        parent_id: data.parent_id || null,
        prefecture_code: data.prefecture_code ?? "",
        base_city_code: data.base_city_code ?? "",
        name: data.name ?? "",
        sales_area_id: data.sales_area_id || null,
        user_id: data.user_id || null,
        enabled: data.enabled === true,
      };
    });

    const staff = staffSnapshot.docs
      .filter((item) => item.data().deleted !== true)
      .map((item) => {
        const data = item.data();

        return {
          id: item.id,
          code: data.code ?? "",
          name: data.name ?? "",
          name_short: data.name_short ?? "",
          branch: data.branch ?? "",
          enabled: data.enabled === true,
          is_employee: data.is_employee === true,
        };
      });

    res.json({
      areas,
      prefectures: prefectureRows,
      cities,
      staff,
    });
  } catch (error) {
    console.error("営業地区データ取得エラー:", error);

    res.status(500).json({
      error: "営業地区データを取得できませんでした。",
    });
  }
});

// 営業地区を新規登録
router.post("/areas", async (req: Request, res: Response) => {
  const { prefecture_code, name } = req.body;

  if (
    !prefecture_code ||
    typeof name !== "string" ||
    !name.trim()
  ) {
    res.status(400).json({
      error: "都道府県と営業地区名を指定してください。",
    });
    return;
  }

  try {
    const areaRef = areasRef.doc();

    const area = await adminDb.runTransaction(
      async (transaction) => {
        const snapshot = await transaction.get(
          areasRef.where(
            "prefecture_code",
            "==",
            prefecture_code
          )
        );

        if (
          snapshot.docs.some(
            (item) => item.data().name === name.trim()
          )
        ) {
          return null;
        }

        const nextOrder =
          snapshot.docs.reduce(
            (max, item) =>
              Math.max(
                max,
                Number(item.data().sort_order ?? 0)
              ),
            -1
          ) + 1;

        const data = {
          prefecture_code,
          name: name.trim(),
          memo: null,
          enabled: true,
          sort_order: nextOrder,
        };

        transaction.set(areaRef, {
          ...data,
          created_at: FieldValue.serverTimestamp(),
          updated_at: FieldValue.serverTimestamp(),
        });

        return {
          id: areaRef.id,
          ...data,
        };
      }
    );

    if (!area) {
      res.status(409).json({
        error: "同じ営業地区名が既に登録されています。",
      });
      return;
    }

    res.status(201).json({ area });
  } catch (error) {
    console.error("営業地区登録エラー:", error);

    res.status(500).json({
      error: "営業地区を登録できませんでした。",
    });
  }
});

// 営業地区名・メモを更新
router.put("/areas/:id", async (req: Request, res: Response) => {
  const { name, memo } = req.body;
  const id = String(req.params.id);

  if (typeof name !== "string" || !name.trim()) {
    res.status(400).json({
      error: "営業地区名を指定してください。",
    });
    return;
  }

  try {
    const areaRef = areasRef.doc(id);
    const snapshot = await areaRef.get();

    if (!snapshot.exists) {
      res.status(404).json({
        error: "営業地区が見つかりません。",
      });
      return;
    }

    const data = snapshot.data()!;

    await areaRef.update({
      name: name.trim(),
      memo: memo ?? null,
      updated_at: FieldValue.serverTimestamp(),
    });

    res.json({
      area: {
        id,
        prefecture_code: data.prefecture_code,
        name: name.trim(),
        memo: memo ?? null,
        enabled: data.enabled === true,
        sort_order: data.sort_order ?? 0,
      },
    });
  } catch (error) {
    console.error("営業地区更新エラー:", error);

    res.status(500).json({
      error: "営業地区を更新できませんでした。",
    });
  }
});

// 営業地区の有効・無効を切り替え
router.patch(
  "/areas/:id/enabled",
  async (req: Request, res: Response) => {
    const id = String(req.params.id);

    try {
      const areaRef = areasRef.doc(id);
      const snapshot = await areaRef.get();

      if (!snapshot.exists) {
        res.status(404).json({
          error: "営業地区が見つかりません。",
        });
        return;
      }

      const enabled = Boolean(req.body.enabled);

      await areaRef.update({
        enabled,
        updated_at: FieldValue.serverTimestamp(),
      });

      res.json({
        area: {
          id,
          enabled,
        },
      });
    } catch (error) {
      console.error("営業地区状態更新エラー:", error);

      res.status(500).json({
        error: "営業地区の状態を更新できませんでした。",
      });
    }
  }
);

// 営業地区の並び順を更新
router.patch(
  "/areas/reorder",
  async (req: Request, res: Response) => {
    const { ids } = req.body;

    if (
      !Array.isArray(ids) ||
      ids.some(
        (id) => typeof id !== "string" || !id
      ) ||
      new Set(ids).size !== ids.length
    ) {
      res.status(400).json({
        error: "並び順データが不正です。",
      });
      return;
    }

    try {
      const batch = adminDb.batch();

      ids.forEach((id, index) => {
        batch.update(areasRef.doc(id), {
          sort_order: index,
          updated_at: FieldValue.serverTimestamp(),
        });
      });

      await batch.commit();

      res.json({ success: true });
    } catch (error) {
      console.error("営業地区並び順更新エラー:", error);

      res.status(500).json({
        error: "営業地区の並び順を更新できませんでした。",
      });
    }
  }
);

// 市区町村を営業地区に割り当て・解除
router.patch(
  "/cities/:id/area",
  async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const salesAreaId = req.body.sales_area_id || "";

    try {
      const cityRef = citiesRef.doc(id);
      const snapshot = await cityRef.get();

      if (!snapshot.exists) {
        res.status(404).json({
          error: "市区町村が見つかりません。",
        });
        return;
      }

      await cityRef.update({
        sales_area_id: salesAreaId,
        updated_at: FieldValue.serverTimestamp(),
      });

      res.json({
        city: {
          id,
          sales_area_id: salesAreaId || null,
        },
      });
    } catch (error) {
      console.error("市区町村割り当て更新エラー:", error);

      res.status(500).json({
        error: "市区町村の割り当てを更新できませんでした。",
      });
    }
  }
);

// 市区町村の有効・無効を切り替え
router.patch(
  "/cities/:id/enabled",
  async (req: Request, res: Response) => {
    const id = String(req.params.id);

    try {
      const cityRef = citiesRef.doc(id);
      const snapshot = await cityRef.get();

      if (!snapshot.exists) {
        res.status(404).json({
          error: "市区町村が見つかりません。",
        });
        return;
      }

      const enabled = Boolean(req.body.enabled);

      await cityRef.update({
        enabled,
        updated_at: FieldValue.serverTimestamp(),
      });

      res.json({
        city: {
          id,
          enabled,
        },
      });
    } catch (error) {
      console.error("市区町村状態更新エラー:", error);

      res.status(500).json({
        error: "市区町村の状態を更新できませんでした。",
      });
    }
  }
);

// 市区町村の担当者を割り当て・解除
router.patch(
  "/cities/:id/user",
  async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const userId = req.body.user_id || "";

    try {
      const cityRef = citiesRef.doc(id);
      const snapshot = await cityRef.get();

      if (!snapshot.exists) {
        res.status(404).json({
          error: "市区町村が見つかりません。",
        });
        return;
      }

      await cityRef.update({
        user_id: userId,
        updated_at: FieldValue.serverTimestamp(),
      });

      res.json({
        city: {
          id,
          user_id: userId || null,
        },
      });
    } catch (error) {
      console.error("担当者割り当て更新エラー:", error);

      res.status(500).json({
        error: "担当者の割り当てを更新できませんでした。",
      });
    }
  }
);

// 子地区を新規登録
router.post(
  "/cities/:id/children",
  async (req: Request, res: Response) => {
    const id = String(req.params.id);

    const name =
      typeof req.body.name === "string"
        ? req.body.name.trim()
        : "";

    if (!name) {
      res.status(400).json({
        error: "子地区名を指定してください。",
      });
      return;
    }

    try {
      const parentRef = citiesRef.doc(id);
      const childRef = citiesRef.doc();

      const result = await adminDb.runTransaction(
        async (transaction) => {
          const parentSnapshot =
            await transaction.get(parentRef);

          if (!parentSnapshot.exists) {
            return {
              status: 404,
              error: "親となる市区町村が見つかりません。",
            };
          }

          const parent = parentSnapshot.data()!;

          if (parent.parent_id) {
            return {
              status: 400,
              error: "子地区の下に子地区は登録できません。",
            };
          }

          const childrenSnapshot =
            await transaction.get(
              citiesRef.where("parent_id", "==", id)
            );

          if (
            childrenSnapshot.docs.some(
              (item) => item.data().name === name
            )
          ) {
            return {
              status: 409,
              error: "同じ名前の子地区が既に登録されています。",
            };
          }

          const data = {
            parent_id: id,
            prefecture_code: parent.prefecture_code,
            base_city_code: parent.base_city_code ?? "",
            name,
            sales_area_id: "",
            user_id: "",
            enabled: true,
          };

          transaction.set(childRef, {
            ...data,
            created_at: FieldValue.serverTimestamp(),
            updated_at: FieldValue.serverTimestamp(),
          });

          transaction.update(parentRef, {
            enabled: false,
            sales_area_id: "",
            updated_at: FieldValue.serverTimestamp(),
          });

          return {
            status: 201,
            city: {
              id: childRef.id,
              ...data,
              sales_area_id: null,
              user_id: null,
            },
          };
        }
      );

      if (result.error) {
        res.status(result.status).json({
          error: result.error,
        });
        return;
      }

      res.status(201).json({
        city: result.city,
      });
    } catch (error) {
      console.error("子地区登録エラー:", error);

      res.status(500).json({
        error: "子地区を登録できませんでした。",
      });
    }
  }
);

// 市区町村が会社で使用されている件数を取得
router.get(
  "/cities/:id/usage",
  async (req: Request, res: Response) => {
    const id = String(req.params.id);

    try {
      const snapshot = await citiesRef.doc(id).get();

      if (!snapshot.exists) {
        res.status(404).json({
          error: "市区町村が見つかりません。",
        });
        return;
      }

      const usageSnapshot = await companiesRef
        .where("city_id", "==", id)
        .count()
        .get();

      res.json({
        usage_count: usageSnapshot.data().count,
      });
    } catch (error) {
      console.error("市区町村使用件数取得エラー:", error);

      res.status(500).json({
        error: "市区町村の使用件数を取得できませんでした。",
      });
    }
  }
);

// 子地区を削除
router.delete(
  "/cities/:id",
  async (req: Request, res: Response) => {
    const id = String(req.params.id);

    try {
      const cityRef = citiesRef.doc(id);

      const result = await adminDb.runTransaction(
        async (transaction) => {
          const citySnapshot =
            await transaction.get(cityRef);

          if (!citySnapshot.exists) {
            return {
              status: 404,
              error: "市区町村が見つかりません。",
            };
          }

          const city = citySnapshot.data()!;

          if (!city.parent_id) {
            return {
              status: 400,
              error: "親となる市区町村は削除できません。",
            };
          }

          const usageSnapshot =
            await transaction.get(
              companiesRef.where("city_id", "==", id)
            );

          if (!usageSnapshot.empty) {
            return {
              status: 409,
              error: "会社で使用されているため削除できません。",
              usage_count: usageSnapshot.size,
            };
          }

          const childrenSnapshot =
            await transaction.get(
              citiesRef.where("parent_id", "==", id)
            );

          if (!childrenSnapshot.empty) {
            return {
              status: 400,
              error: "下位の地区があるため削除できません。",
            };
          }

          const siblingsSnapshot =
            await transaction.get(
              citiesRef.where(
                "parent_id",
                "==",
                city.parent_id
              )
            );

          const parentRef = citiesRef.doc(
            String(city.parent_id)
          );

          const parentSnapshot =
            await transaction.get(parentRef);

          transaction.delete(cityRef);

          if (
            siblingsSnapshot.size === 1 &&
            parentSnapshot.exists
          ) {
            transaction.update(parentRef, {
              enabled: true,
              updated_at: FieldValue.serverTimestamp(),
            });
          }

          return {
            status: 200,
            success: true,
          };
        }
      );

      if (result.error) {
        res.status(result.status).json({
          error: result.error,
          ...(result.usage_count !== undefined
            ? { usage_count: result.usage_count }
            : {}),
        });
        return;
      }

      res.json({ success: true });
    } catch (error) {
      console.error("子地区削除エラー:", error);

      res.status(500).json({
        error: "子地区を削除できませんでした。",
      });
    }
  }
);

// 都道府県の表示・並び順を更新
router.patch(
  "/prefectures/settings",
  async (req: Request, res: Response) => {
    const { settings } = req.body;

    if (!Array.isArray(settings)) {
      res.status(400).json({
        error: "都道府県設定が不正です。",
      });
      return;
    }

    try {
      const validCodes = new Set(
        prefectures.map((item) => item.code)
      );

      const orderedSettings = [...settings]
        .filter((item) => validCodes.has(item.code))
        .sort(
          (a, b) =>
            Number(a.sort_order) - Number(b.sort_order)
        );

      const visibleCodes = orderedSettings
        .filter((item) => item.visible === true)
        .map((item) => String(item.code));

      const sortOrder = orderedSettings.map(
        (item) => String(item.code)
      );

      await settingsRef.set(
        {
          prefecture_settings: {
            visible_codes: visibleCodes,
            sort_order: sortOrder,
          },
          updated_at: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      res.json({ success: true });
    } catch (error) {
      console.error("都道府県設定更新エラー:", error);

      res.status(500).json({
        error: "都道府県設定を更新できませんでした。",
      });
    }
  }
);

export default router;