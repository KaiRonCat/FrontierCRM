
import type { Request, Response, NextFunction } from "express";
import { verifyFirebaseIdToken } from "@frontier/firebase-auth";
import { getFirestore } from "firebase-admin/firestore";

const db = getFirestore();

export async function requireAdmin(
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

  // 1. Firebase IDトークンを検証（失効・無効化も確認）
  let uid: string;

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

  try {
    // 2. Firebase UIDからアカウント情報を取得
    const accountDoc = await db
      .collection("user_accounts")
      .doc(uid)
      .get();

    if (!accountDoc.exists) {
      res.status(403).json({
        error: "Account is not registered.",
      });
      return;
    }

    const account = accountDoc.data();

    // 3. 管理者権限を確認
    if (account?.role !== "admin") {
      res.status(403).json({
        error: "Administrator permission is required.",
      });
      return;
    }

    // 4. 社員マスターとの紐付けを確認
    const userId = account.user_id;

    if (typeof userId !== "string" || !userId.trim()) {
      res.status(403).json({
        error: "Employee information is not linked.",
      });
      return;
    }

    // 5. 在職状態を確認
    const userDoc = await db
      .collection("users")
      .doc(userId)
      .get();

    if (!userDoc.exists || userDoc.data()?.enabled !== true) {
      res.status(403).json({
        error: "Employee account is disabled.",
      });
      return;
    }

    res.locals.uid = uid;
    
    next();
  } catch (error) {
    console.error("Admin authorization error:", error);

    res.status(500).json({
      error: "Authorization check failed.",
    });
  }
}
