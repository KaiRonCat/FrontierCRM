import { Router } from "express";
import { adminDb } from "@frontier/firebase-auth";
import { requireAdmin } from "./admin-auth.js";

const router = Router();

const softwareCollection = adminDb.collection("software");

router.use(requireAdmin);

// ソフトウェア一覧取得
router.get("/", async (_req, res) => {
  try {
    const snapshot = await softwareCollection.get();

    const softwareList = snapshot.docs
      .map((document) => {
        const data = document.data();

        return {
          id: document.id,
          maker: String(data.maker ?? ""),
          code: Number(data.code ?? 1),
          name: String(data.name ?? ""),
          name_short: String(data.name_short ?? ""),
          type: String(data.type ?? ""),
          purpose: String(data.purpose ?? ""),
          sort_no: Number(data.sort_no ?? 0),
          created_at:
            data.created_at?.toDate()?.toISOString() ?? null,
          deleted_at:
            data.deleted_at?.toDate()?.toISOString() ?? null,
        };
      })
      .filter((item) => item.deleted_at == null)
      .sort((a, b) => {
        return (
          a.sort_no - b.sort_no ||
          a.code - b.code
        );
      });

    res.json(softwareList);
  } catch (error) {
    console.error("Software list error:", error);

    res.status(500).json({
      error: "ソフトウェア一覧を取得できませんでした。",
    });
  }
});

// ソフトウェア新規登録
router.post("/", async (req, res) => {
  try {
    const {
      maker,
      code,
      name,
      name_short,
      type,
      purpose,
      sort_no,
    } = req.body;

    const document = await softwareCollection.add({
      maker,
      code: Number(code),
      name,
      name_short,
      type,
      purpose,
      sort_no: Number(sort_no),
      created_at: new Date(),
      deleted_at: null,
    });

    res.status(201).json({
      success: true,
      id: document.id,
    });
  } catch (error) {
    console.error("Software create error:", error);

    res.status(500).json({
      error: "ソフトウェアを登録できませんでした。",
    });
  }
});

// ソフトウェア表示順の保存
router.put("/reorder", async (req, res) => {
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
    await adminDb.runTransaction(async (transaction) => {
      const references = ids.map((id: string) =>
        softwareCollection.doc(id)
      );

      const documents = await Promise.all(
        references.map((reference) =>
          transaction.get(reference)
        )
      );

      for (const document of documents) {
        if (
          !document.exists ||
          document.data()?.deleted_at != null
        ) {
          throw new Error("Software not found.");
        }
      }

      references.forEach((reference, index) => {
        transaction.update(reference, {
          sort_no: index + 1,
        });
      });
    });

    res.json({
      success: true,
    });
  } catch (error) {
    console.error("Software reorder error:", error);

    res.status(500).json({
      error: "表示順を保存できませんでした。",
    });
  }
});

// ソフトウェア更新
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const {
      maker,
      code,
      name,
      name_short,
      type,
      purpose,
      sort_no,
    } = req.body;

    const reference = softwareCollection.doc(id);

    const updated = await adminDb.runTransaction(
      async (transaction) => {
        const document = await transaction.get(reference);

        if (
          !document.exists ||
          document.data()?.deleted_at != null
        ) {
          return false;
        }

        transaction.update(reference, {
          maker,
          code: Number(code),
          name,
          name_short,
          type,
          purpose,
          sort_no: Number(sort_no),
        });

        return true;
      }
    );

    if (!updated) {
      res.status(404).json({
        error: "ソフトウェアが見つかりません。",
      });
      return;
    }

    res.json({
      success: true,
    });
  } catch (error) {
    console.error("Software update error:", error);

    res.status(500).json({
      error: "ソフトウェアを更新できませんでした。",
    });
  }
});

// ソフトウェア論理削除
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const reference = softwareCollection.doc(id);

    const deleted = await adminDb.runTransaction(
      async (transaction) => {
        const document = await transaction.get(reference);

        if (
          !document.exists ||
          document.data()?.deleted_at != null
        ) {
          return false;
        }

        transaction.update(reference, {
          deleted_at: new Date(),
        });

        return true;
      }
    );

    if (!deleted) {
      res.status(404).json({
        error: "ソフトウェアが見つかりません。",
      });
      return;
    }

    res.json({
      success: true,
    });
  } catch (error) {
    console.error("Software delete error:", error);

    res.status(500).json({
      error: "ソフトウェアを削除できませんでした。",
    });
  }
});

export default router;