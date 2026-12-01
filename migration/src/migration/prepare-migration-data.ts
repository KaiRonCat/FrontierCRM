
import { loadMappings } from "./load-mappings.js";
import { loadSourceCompanies } from "./load-source-companies.js";
import { loadSourceVisits } from "./load-source-visits.js";
import { loadUsers } from "./load-users.js";

import { buildCompanyMapping } from "./build-company-mapping.js";
import { selectCompanySources } from "./select-company-source.js";
import { convertCompanies } from "./convert-companies.js";
import { convertContacts } from "./convert-contacts.js";
import { convertLegacyData } from "./convert-legacy-data.js";
import { convertDeliveries } from "./convert-deliveries.js";
import { convertVisits } from "./convert-visits.js";

import { unresolvedUsers } from "./resolve-user.js";

export async function prepareMigrationData() {
  // 1. 名寄せ結果を読み込む
  const mappings = await loadMappings();

  // 2. 旧顧客・営業データを読み込む
  const sourceCompanies = await loadSourceCompanies(mappings);

  // 3. 旧訪問履歴を読み込む
  const sourceVisits = await loadSourceVisits(mappings);

  // 4. 既存ユーザーマスターを読み込む
  const users = await loadUsers();

  // 5. 旧会社IDと名寄せ後IDの対応表を作る
  const companyMapping = buildCompanyMapping(mappings);

  // 6. 基本情報の採用元を決定する
  const selection = selectCompanySources(mappings, sourceCompanies);

  // 7. 各データを変換する
  const companies = await convertCompanies(selection.selected);
  const contacts = convertContacts(selection.selected);
  const legacyData = convertLegacyData(selection.selected);
  const deliveries = convertDeliveries(selection.selected);
  const visits = convertVisits(sourceVisits, companyMapping, users);

  // 8. エラーと未一致情報をまとめる
  const errors = [
    ...selection.errors,
    ...companies.errors,
    ...visits.errors,
  ];

  return {
    mappings,
    companyMapping,
    companies: companies.companies,
    contacts,
    legacyData,
    deliveries,
    visits: visits.visits,
    errors,
    unresolvedUsers: [...unresolvedUsers.values()],
  };
}
