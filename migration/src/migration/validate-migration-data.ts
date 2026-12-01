
import type { prepareMigrationData } from "./prepare-migration-data.js";

type MigrationData = Awaited<ReturnType<typeof prepareMigrationData>>;

export interface MigrationValidationResult {
  valid: boolean;
  errors: string[];
  counts: {
    mappings: number;
    companies: number;
    contacts: number;
    legacyData: number;
    deliveries: number;
    visits: number;
    unresolvedUsers: number;
  };
}

export function validateMigrationData(
  data: MigrationData
): MigrationValidationResult {
  const errors: string[] = [];

  const mergedIds = new Set<number>();
  const partyIds = new Set<number>();

  // Firestore登録時に同じドキュメントIDになるデータの重複チェック用
  const contactKeys = new Set<string>();
  const legacyDataKeys = new Set<string>();

  for (const company of data.companies) {
    if (mergedIds.has(company.mergedId)) {
      errors.push(
        `名寄せ後会社ID ${company.mergedId} が重複しています。`
      );
    }

    mergedIds.add(company.mergedId);

    const partyId = company.data["party_id"];

    if (
      typeof partyId !== "number" ||
      !Number.isFinite(partyId)
    ) {
      errors.push(
        `名寄せ後会社ID ${company.mergedId} の party_id が数値ではありません。`
      );
    } else {
      if (partyId !== company.mergedId) {
        errors.push(
          `名寄せ後会社ID ${company.mergedId} と party_id ${partyId} が一致しません。`
        );
      }

      if (partyIds.has(partyId)) {
        errors.push(
          `party_id ${partyId} が重複しています。`
        );
      }

      partyIds.add(partyId);
    }

    const name = company.data["name"];

    if (typeof name !== "string" || !name.trim()) {
      errors.push(
        `名寄せ後会社ID ${company.mergedId} の会社名が空です。`
      );
    }
  }

  for (const contact of data.contacts) {
    if (!mergedIds.has(contact.mergedCompanyId)) {
      errors.push(
        `担当者の会社ID ${contact.mergedCompanyId} が会社データにありません。`
      );
    }

    const key = JSON.stringify([
      contact.mergedCompanyId,
      contact.name,
      contact.role,
      contact.mobile,
    ]);

    if (contactKeys.has(key)) {
      errors.push(
        `会社ID ${contact.mergedCompanyId} の担当者「${contact.name}」が重複しています。`
      );
    }

    contactKeys.add(key);
  }

  for (const legacy of data.legacyData) {
    if (!mergedIds.has(legacy.mergedCompanyId)) {
      errors.push(
        `旧データの会社ID ${legacy.mergedCompanyId} が会社データにありません。`
      );
    }

    const key = JSON.stringify([
      legacy.mergedCompanyId,
      legacy.data,
    ]);

    if (legacyDataKeys.has(key)) {
      errors.push(
        `会社ID ${legacy.mergedCompanyId} の旧データが重複しています。`
      );
    }

    legacyDataKeys.add(key);
  }

  for (const delivery of data.deliveries) {
    if (!mergedIds.has(delivery.mergedCompanyId)) {
      errors.push(
        `納品情報の会社ID ${delivery.mergedCompanyId} が会社データにありません。`
      );
    }

    if (!delivery.softwareSourceName) {
      errors.push(
        `名寄せ後会社ID ${delivery.mergedCompanyId} のソフト名が空です。`
      );
    }
  }

  for (const visit of data.visits) {
    if (!mergedIds.has(visit.mergedCompanyId)) {
      errors.push(
        `訪問履歴の会社ID ${visit.mergedCompanyId} が会社データにありません。`
      );
    }
  }

  errors.push(...data.errors);

  return {
    valid: errors.length === 0,
    errors,
    counts: {
      mappings: data.mappings.length,
      companies: data.companies.length,
      contacts: data.contacts.length,
      legacyData: data.legacyData.length,
      deliveries: data.deliveries.length,
      visits: data.visits.length,
      unresolvedUsers: data.unresolvedUsers.length,
    },
  };
}
