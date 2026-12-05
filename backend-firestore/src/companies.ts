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

// 会社一覧・ソフトウェアマスター
router.get("/", requireAuth, async (_req: Request, res: Response) => {
  try {
    const [companySnapshot, softwareSnapshot] = await Promise.all([
      adminDb.collection("companies").get(),
      adminDb.collection("software").get(),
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

    res.json({ companies, software });
  } catch (error) {
    console.error("Company list error:", error);

    res.status(500).json({
      error: "顧客一覧を取得できませんでした。",
    });
  }
});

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