import type { Request, Response, NextFunction } from "express";

import { verifyFirebaseIdToken } from "@frontier/firebase-auth";
import { pool } from "./postgres-conn.js";

// ログイン済みの有効な社員を認証
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({
      error: "Authentication token is required.",
    });
    return;
  }

  const idToken = authorization.substring(7);

  let uid: string;

  // Firebase IDトークンを検証
  try {
    const decodedToken = await verifyFirebaseIdToken(idToken);
    uid = decodedToken.uid;
  } catch (error) {
    console.error("Firebase token verification error:", error);

    res.status(401).json({
      error: "Authentication failed.",
    });
    return;
  }

  // PostgreSQLで社員アカウントを確認
  try {
    const result = await pool.query(
      `
      SELECT
        ua.firebase_uid,
        ua.user_id,
        ua.role,
        u.name,
        u.name_short
      FROM employee.user_accounts AS ua
      INNER JOIN employee.users AS u
        ON u.id = ua.user_id
      WHERE ua.firebase_uid = $1
        AND u.enabled = TRUE
        AND u.deleted_at IS NULL
      `,
      [uid]
    );

    if (result.rowCount === 0) {
      res.status(403).json({
        error: "Active employee account is required.",
      });
      return;
    }

    res.locals.uid = uid;
    res.locals.userId = result.rows[0].user_id;
    res.locals.role = result.rows[0].role;

    next();
  } catch (error) {
    console.error("Authentication check error:", error);

    res.status(500).json({
      error: "Authentication check failed.",
    });
  }
}

// 管理者専用認証
export async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireAuth(req, res, () => {
    if (res.locals.role !== "admin") {
      res.status(403).json({
        error: "Administrator permission is required.",
      });
      return;
    }

    next();
  });
}