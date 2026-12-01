
import { Router, type Request, type Response } from "express";
import { pool } from "./postgres-conn.js";
import { requireAuth } from "./admin-auth.js";

const router = Router();

// 会社一覧・ソフトウェアマスター
router.get("/", requireAuth, async (_req: Request, res: Response) => {
  try {
    const [companies, software] = await Promise.all([
      pool.query(`
        SELECT *
        FROM customer.companies
        WHERE deleted_at IS NULL
        ORDER BY name
      `),
      pool.query(`
        SELECT *
        FROM master.software
        WHERE deleted_at IS NULL
        ORDER BY sort_no, id
      `),
    ]);

    res.json({
      companies: companies.rows,
      software: software.rows,
    });
  } catch (error) {
    console.error("Company list error:", error);
    res.status(500).json({
      error: "Failed to retrieve companies.",
    });
  }
});

// 会社詳細関連情報
router.get("/:companyId", requireAuth, async (req: Request, res: Response) => {
  const companyId = req.params.companyId;

    if (
      typeof companyId !== "string" ||
      !/^\d+$/.test(companyId)
    ) {
      res.status(400).json({ error: "Invalid company ID." });
      return;
    }
    
  try {
    const [
      company,
      contacts,
      deliveries,
      categories,
      legacy,
      visits,
    ] = await Promise.all([
      pool.query(
        `SELECT * FROM customer.companies
         WHERE id = $1 AND deleted_at IS NULL`,
        [companyId]
      ),
      pool.query(
        `SELECT * FROM customer.company_contacts
         WHERE company_id = $1 ORDER BY id`,
        [companyId]
      ),
      pool.query(
        `SELECT * FROM customer.company_deliveries
         WHERE company_id = $1 AND deleted_at IS NULL ORDER BY id`,
        [companyId]
      ),
      pool.query(
        `SELECT * FROM master.delivery_categories
         WHERE deleted_at IS NULL ORDER BY sort_no, id`
      ),
      pool.query(
        `SELECT * FROM customer.company_legacy_data
         WHERE company_id = $1 ORDER BY id`,
        [companyId]
      ),
      pool.query(
        `SELECT * FROM customer.visit_history
         WHERE company_id = $1 AND deleted_at IS NULL
         ORDER BY date DESC, id DESC`,
        [companyId]
      ),
    ]);

    if (company.rows.length === 0) {
      res.status(404).json({ error: "Company not found." });
      return;
    }

    res.json({
      company: company.rows[0],
      contacts: contacts.rows,
      deliveries: deliveries.rows,
      deliveryCategories: categories.rows,
      legacyRecords: legacy.rows,
      visits: visits.rows,
    });
  } catch (error) {
    console.error("Company detail error:", error);
    res.status(500).json({
      error: "Failed to retrieve company details.",
    });
  }
});

export default router;