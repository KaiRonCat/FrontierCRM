import "dotenv/config";

import {
  initializeApp,
  cert,
  getApps,
} from "firebase-admin/app";

import {
  getAuth,
  type DecodedIdToken,
} from "firebase-admin/auth";

import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";

// Firebase Admin SDKの初期化
const serviceAccountPath =
  process.env.FIREBASE_SERVICE_ACCOUNT_PATH;

if (!serviceAccountPath) {
  throw new Error(
    "FIREBASE_SERVICE_ACCOUNT_PATH is not set."
  );
}

const serviceAccount = JSON.parse(
  readFileSync(serviceAccountPath, "utf-8")
);

const firebaseApp =
  getApps().length === 0
    ? initializeApp({
        credential: cert(serviceAccount),
      })
    : getApps()[0];

if (!firebaseApp) {
  throw new Error("Firebase Admin SDK initialization failed.");
}

// Firebase Authentication
export const adminAuth = getAuth(firebaseApp);

// Cloud Firestore
export const adminDb = getFirestore(firebaseApp);

// Firebase IDトークンの検証
export async function verifyFirebaseIdToken(
  idToken: string
): Promise<DecodedIdToken> {
  return adminAuth.verifyIdToken(idToken, true);
}