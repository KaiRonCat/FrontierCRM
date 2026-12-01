import type { MigrationDealer } from "./load-dealers.js";

export interface UnresolvedDealer {
  sourceName: string;
}

export const unresolvedDealers = new Map<string, UnresolvedDealer>();

const dealerAliases: Record<string, string> = {
  "river village": "川村",
};

function normalizeDealerName(value: string): string {
  return value
    .trim()
    .replace(/^[0-9０-９]+\s*/, "")
    .replace(/[（]/g, "(")
    .replace(/[）]/g, ")")
    .replace(/\s+/g, "")
    .toLowerCase();
}

export function resolveDealer(
  sourceName: string | null | undefined,
  dealers: MigrationDealer[]
): MigrationDealer | null {
  const name = (sourceName ?? "").trim();

  if (!name) {
    return null;
  }

  const aliasedName = dealerAliases[name.toLowerCase()] ?? name;
  const targetName = normalizeDealerName(aliasedName);

  const normalizedDealers = dealers.map((dealer) => ({
    dealer,
    normalizedName: normalizeDealerName(dealer.name),
  }));

  // 数字部分などを除いた名称で完全一致
  const exactMatches = normalizedDealers.filter(
    (item) => item.normalizedName === targetName
  );

  if (exactMatches.length === 1) {
    const match = exactMatches[0];
    if (match) {
      return match.dealer;
    }
  }

  // 完全一致しない場合は部分一致
  if (exactMatches.length === 0) {
    const partialMatches = normalizedDealers.filter(
      (item) =>
        item.normalizedName.includes(targetName) ||
        targetName.includes(item.normalizedName)
    );

    if (partialMatches.length === 1) {
      const match = partialMatches[0];
      if (match) {
        return match.dealer;
      }
    }
  }

  // 複数候補または未一致の場合は、誤登録を防ぐため未照合として記録
  unresolvedDealers.set(name, { sourceName: name });
  return null;
}
