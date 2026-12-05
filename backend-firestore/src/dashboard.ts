import { Router } from "express";
import { adminDb } from "@frontier/firebase-auth";
import { requireAuth } from "./admin-auth.js";

const router = Router();

router.use(requireAuth);

// ユーザー設定取得
router.get("/settings", async (_req, res) => {
  try {
    const snapshot = await adminDb
      .collection("user_settings")
      .where("user_id", "==", res.locals.userId)
      .limit(1)
      .get();

    res.json({
      layout_json: snapshot.docs[0]?.data()?.layout_json ?? {},
    });
  } catch (error) {
    console.error("Dashboard settings load error:", error);

    res.status(500).json({
      error: "Failed to load dashboard settings.",
    });
  }
});

// ユーザー設定保存
router.put("/settings", async (req, res) => {
  const { device, widgets } = req.body ?? {};

  if (
    (device !== "pc" && device !== "mobile") ||
    !Array.isArray(widgets)
  ) {
    res.status(400).json({
      error: "Invalid dashboard settings.",
    });
    return;
  }

  try {
    const collection = adminDb.collection("user_settings");
    const userId = res.locals.userId;

    await adminDb.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(
        collection.where("user_id", "==", userId).limit(1)
      );

      if (snapshot.empty) {
        transaction.set(collection.doc(), {
          user_id: userId,
          layout_json: {
            pc: {
              dashboard: { widgets },
            },
            mobile: {
              dashboard: { widgets },
            },
          },
          last_filters: {},
          last_tabs: {},
          updated_at: new Date(),
        });

        return;
      }

        const settingsDoc = snapshot.docs[0];

        if (!settingsDoc) {
          throw new Error("User settings document not found.");
        }

        transaction.update(settingsDoc.ref, {

        [`layout_json.${device}.dashboard.widgets`]: widgets,
        updated_at: new Date(),
      });
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Dashboard settings save error:", error);

    res.status(500).json({
      error: "Failed to save dashboard settings.",
    });
  }
});

// 連絡事項取得
router.get("/notices", async (_req, res) => {
  try {
    const snapshot = await adminDb
      .collection("office_notices")
      .get();

    const notices = snapshot.docs.map((item) => {
      const data = item.data();

      return {
        id: item.id,
        office: typeof data.office === "string" ? data.office : "",
        text: typeof data.text === "string" ? data.text : "",
      };
    });

    res.json({ notices });
  } catch (error) {
    console.error("Office notices load error:", error);

    res.status(500).json({
      error: "Failed to load office notices.",
    });
  }
});

// 連絡事項更新
router.put("/notices/:id", async (req, res) => {
  const id = req.params.id;
  const text = req.body?.text;

  if (
    typeof id !== "string" ||
    id.trim() === "" ||
    id.includes("/") ||
    typeof text !== "string" ||
    text.trim() === ""
  ) {
    res.status(400).json({
      error: "Invalid office notice.",
    });
    return;
  }

  try {
    const noticeRef = adminDb
      .collection("office_notices")
      .doc(id);

    const updated = await adminDb.runTransaction(
      async (transaction) => {
        const snapshot = await transaction.get(noticeRef);

        if (!snapshot.exists) {
          return false;
        }

        transaction.update(noticeRef, {
          text: text.trim(),
        });

        return true;
      }
    );

    if (!updated) {
      res.status(404).json({
        error: "Office notice not found.",
      });
      return;
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Office notice update error:", error);

    res.status(500).json({
      error: "Failed to update office notice.",
    });
  }
});

export default router;