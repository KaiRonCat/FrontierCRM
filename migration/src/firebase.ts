
import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";
import { config } from "./config.js";

const serviceAccount = JSON.parse(
  readFileSync(config.firebase.serviceAccountPath, "utf8")
);

const app =
  getApps()[0] ??
  initializeApp({
    credential: cert(serviceAccount),
    projectId: config.firebase.projectId,
  });

export const db = getFirestore(app);
