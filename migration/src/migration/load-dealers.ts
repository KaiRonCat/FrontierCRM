import { db } from "../firebase.js";

export interface MigrationDealer {
  id: string;
  name: string;
}

export async function loadDealers(): Promise<MigrationDealer[]> {
  const snapshot = await db.collection("dealer_master").get();

  return snapshot.docs.map((doc) => {
    const data = doc.data();

    return {
      id: doc.id,
      name: String(data.name ?? ""),
    };
  });
}