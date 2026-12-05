import { Router } from "express";
import { adminDb } from "@frontier/firebase-auth";
import { requireAuth, requireAdmin } from "./admin-auth.js";

const router = Router();

const dealerCollection = adminDb.collection("dealer_master");

interface BulkDealerItem {
  id: string | null;
  name: string;
  is_internal: boolean;
}

router.use(requireAuth);

// 販売店・営業所一覧取得
router.get("/", async (_req, res) => {
  try {
    const snapshot = await dealerCollection.get();

    const dealers = snapshot.docs
      .map((document) => {
        const data = document.data();

        return {
          id: document.id,
          name: String(data.name ?? ""),
          sort_no: Number(data.sort_no ?? 0),
          is_internal: data.is_internal === true,
        };
      })
      .sort((a, b) => {
        return (
          a.sort_no - b.sort_no ||
          a.name.localeCompare(b.name, "ja")
        );
      });

    res.json(dealers);
  } catch (error) {
    console.error("Dealer list error:", error);

    res.status(500).json({
      error: "販売店・営業所一覧を取得できませんでした。",
    });
  }
});

// 販売店・営業所の新規登録
router.post("/", requireAdmin, async (req, res) => {
  const { name, is_internal } = req.body;

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof is_internal !== "boolean"
  ) {
    res.status(400).json({
      error: "登録内容が正しくありません。",
    });
    return;
  }

  try {
    const reference = dealerCollection.doc();

    const created = await adminDb.runTransaction(
      async (transaction) => {
        const snapshot = await transaction.get(
          dealerCollection
        );

        const duplicate = snapshot.docs.some(
          (document) =>
            document.data().name === name.trim()
        );

        if (duplicate) {
          return false;
        }

        const nextSortNo =
          snapshot.docs.reduce(
            (max, document) =>
              Math.max(
                max,
                Number(document.data().sort_no ?? 0)
              ),
            0
          ) + 1;

        transaction.set(reference, {
          name: name.trim(),
          sort_no: nextSortNo,
          is_internal,
        });

        return true;
      }
    );

    if (!created) {
      res.status(409).json({
        error: "同じ名称が既に登録されています。",
      });
      return;
    }

    res.status(201).json({
      success: true,
      id: reference.id,
    });
  } catch (error) {
    console.error("Dealer create error:", error);

    res.status(500).json({
      error: "販売店・営業所を登録できませんでした。",
    });
  }
});

// 販売店・営業所の一括保存
router.put("/bulk", requireAdmin, async (req, res) => {
  const { items } = req.body ?? {};

  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    items.length > 500
  ) {
    res.status(400).json({
      error: "保存内容が正しくありません。",
    });
    return;
  }

  const dealers: BulkDealerItem[] = [];

  for (const item of items) {
    if (
      !item ||
      typeof item !== "object" ||
      (
        item.id !== null &&
        (
          typeof item.id !== "string" ||
          !item.id.trim() ||
          item.id.includes("/") ||
          item.id === "." ||
          item.id === ".."
        )
      ) ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      typeof item.is_internal !== "boolean"
    ) {
      res.status(400).json({
        error: "保存内容が正しくありません。",
      });
      return;
    }

    dealers.push({
      id: item.id,
      name: item.name.trim(),
      is_internal: item.is_internal,
    });
  }

  const names = dealers.map((item) => item.name);

  if (new Set(names).size !== names.length) {
    res.status(409).json({
      error: "同じ名称が複数登録されています。",
    });
    return;
  }

  const existingIds = dealers
    .map((item) => item.id)
    .filter((id): id is string => id !== null);

  if (
    new Set(existingIds).size !== existingIds.length
  ) {
    res.status(400).json({
      error: "保存対象が重複しています。",
    });
    return;
  }

  try {
    const result = await adminDb.runTransaction(
      async (transaction) => {
        const snapshot = await transaction.get(
          dealerCollection
        );

        const currentIds = new Set(
          snapshot.docs.map((document) => document.id)
        );

        // 既存データの不足・不一致を確認
        if (
          existingIds.length !== snapshot.size ||
          !existingIds.every((id) => currentIds.has(id))
        ) {
          return false;
        }

        dealers.forEach((item, index) => {
          const values = {
            name: item.name,
            is_internal: item.is_internal,
            sort_no: index + 1,
          };

          if (item.id === null) {
            const reference = dealerCollection.doc();

            transaction.set(reference, values);
          } else {
            const reference = dealerCollection.doc(
              item.id
            );

            transaction.update(reference, values);
          }
        });

        return true;
      }
    );

    if (!result) {
      res.status(409).json({
        error:
          "一覧が変更されています。再読み込みしてください。",
      });
      return;
    }

    res.json({
      success: true,
    });
  } catch (error) {
    console.error("Dealer bulk save error:", error);

    res.status(500).json({
      error: "販売店・営業所を一括保存できませんでした。",
    });
  }
});

// 表示順の保存
router.put("/reorder", requireAdmin, async (req, res) => {
  const { ids } = req.body;

  if (
    !Array.isArray(ids) ||
    !ids.every(
      (id) =>
        typeof id === "string" &&
        id.trim() !== "" &&
        !id.includes("/")
    ) ||
    new Set(ids).size !== ids.length
  ) {
    res.status(400).json({
      error: "表示順の指定が正しくありません。",
    });
    return;
  }

  try {
    const updated = await adminDb.runTransaction(
      async (transaction) => {
        const snapshot = await transaction.get(
          dealerCollection
        );

        const existingIds = new Set(
          snapshot.docs.map((document) => document.id)
        );

        if (
          ids.length !== snapshot.size ||
          !ids.every((id: string) => existingIds.has(id))
        ) {
          return false;
        }

        ids.forEach((id: string, index: number) => {
          transaction.update(
            dealerCollection.doc(id),
            {
              sort_no: index + 1,
            }
          );
        });

        return true;
      }
    );

    if (!updated) {
      res.status(409).json({
        error: "一覧が変更されています。再読み込みしてください。",
      });
      return;
    }

    res.json({
      success: true,
    });
  } catch (error) {
    console.error("Dealer reorder error:", error);

    res.status(500).json({
      error: "表示順を保存できませんでした。",
    });
  }
});

// 販売店・営業所の更新
router.put("/:id", requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, is_internal } = req.body;

  if (
    typeof id !== "string" ||
    !id.trim() ||
    id.includes("/") ||
    id === "." ||
    id === ".." ||
    typeof name !== "string" ||
    !name.trim() ||
    typeof is_internal !== "boolean"
  ) {
    res.status(400).json({
      error: "更新内容が正しくありません。",
    });
    return;
  }

  try {
    const reference = dealerCollection.doc(id);

    const result = await adminDb.runTransaction(
      async (transaction) => {
        const snapshot = await transaction.get(
          dealerCollection
        );

        const document = snapshot.docs.find(
          (item) => item.id === id
        );

        if (!document) {
          return "not_found";
        }

        const duplicate = snapshot.docs.some(
          (item) =>
            item.id !== id &&
            item.data().name === name.trim()
        );

        if (duplicate) {
          return "duplicate";
        }

        transaction.update(reference, {
          name: name.trim(),
          is_internal,
        });

        return "success";
      }
    );

    if (result === "not_found") {
      res.status(404).json({
        error: "販売店・営業所が見つかりません。",
      });
      return;
    }

    if (result === "duplicate") {
      res.status(409).json({
        error: "同じ名称が既に登録されています。",
      });
      return;
    }

    res.json({
      success: true,
    });
  } catch (error) {
    console.error("Dealer update error:", error);

    res.status(500).json({
      error: "販売店・営業所を更新できませんでした。",
    });
  }
});

export default router;