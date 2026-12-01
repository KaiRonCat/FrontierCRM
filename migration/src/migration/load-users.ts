import { db } from "../firebase.js";

export interface MigrationUser {
  id: string;
  name: string;
  enabled: boolean;
}

export async function loadUsers(): Promise<MigrationUser[]> {
  const snapshot = await db.collection("users").get();

  return snapshot.docs
    .filter((doc) => {
      const data = doc.data();
      return String(data.code ?? "").trim() !== "";
    })
    .map((doc) => {
      const data = doc.data();

      return {
        id: doc.id,
        name: String(data.name_short ?? "").trim(),
        enabled: data.enabled === true,
      };
    });
}