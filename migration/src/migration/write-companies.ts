import { FieldValue } from "firebase-admin/firestore";
import { db } from "../firebase.js";
import type { ConvertedCompany } from "./convert-companies.js";

const companiesCollection = db.collection("companies");
const mappingCollection = db.collection("migration_company_mapping");

export interface CompanyIdMapping {
  partyId: number;
  companyId: string;
}

/**
 * 会社情報をFirestoreへ登録する。
 *
 * - companiesのドキュメントIDはFirestore自動採番
 * - party_idは旧名寄せ後IDを保持
 * - migration_company_mappingで両IDを対応付ける
 * - 登録済みの会社は上書きしない
 * - トランザクションで会社登録と対応表登録を同時に行う
 */
export async function writeCompanies(
  companies: ConvertedCompany[]
): Promise<CompanyIdMapping[]> {
  const mappings: CompanyIdMapping[] = [];

  for (const company of companies) {
    const partyId = company.mergedId;
    const mappingRef = mappingCollection.doc(String(partyId));
    const companyRef = companiesCollection.doc();

    const result = await db.runTransaction(async (transaction) => {
      const mappingSnapshot = await transaction.get(mappingRef);

      if (mappingSnapshot.exists) {
        const existing = mappingSnapshot.data();
        const companyId = String(existing?.company_id ?? "");

        if (!companyId) {
          throw new Error(
            `party_id ${partyId}: 会社ID対応表が不正です。`
          );
        }

        return {
          partyId,
          companyId,
          created: false,
        };
      }

      transaction.create(companyRef, {
        ...company.data,
        party_id: partyId,
        created_at:
          company.data.created_at ?? FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp(),
      });

      transaction.create(mappingRef, {
        party_id: partyId,
        company_id: companyRef.id,
        created_at: FieldValue.serverTimestamp(),
      });

      return {
        partyId,
        companyId: companyRef.id,
        created: true,
      };
    });

    mappings.push({
      partyId: result.partyId,
      companyId: result.companyId,
    });

    if (result.created) {
      console.log(
        `会社登録: party_id=${partyId}, company_id=${result.companyId}`
      );
    } else {
      console.log(
        `登録済み会社を再利用: party_id=${partyId}, company_id=${result.companyId}`
      );
    }
  }

  return mappings;
}