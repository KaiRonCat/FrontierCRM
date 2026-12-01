
import type { MigrationUser } from "./load-users.js";

export type HistorySource = "sales" | "customer";

export interface UnresolvedUser {
  source: HistorySource;
  name: string;
}

export const unresolvedUsers = new Map<string, UnresolvedUser>();

function normalizeUserName(value: string): string {
  return value
    .trim()
    .replace(/[（]/g, "(")
    .replace(/[）]/g, ")")
    .replace(/\s+/g, "")
    .toLowerCase();
}

/**
 * 旧データの担当者名を、ユーザーマスターに登録する名前へ変換する。
 * 該当しない場合は、元の表記を維持する。
 */
export function getTargetUserName(
  sourceName: string | null | undefined,
  source: HistorySource
): string | null {
  const name = (sourceName ?? "").trim();

  if (!name || (source === "sales" && name === "自動")) {
    return null;
  }

  let targetName = name;

  if (source === "sales") {
    const aliases: Record<string, string> = {
      "北之園": "大塚（忍）",
    };

    const alias = Object.entries(aliases).find(
      ([key]) => normalizeUserName(key) === normalizeUserName(name)
    );

    targetName = alias?.[1] ?? name;
  }

  if (source === "customer") {
    const aliases: Record<string, string> = {
      "忍": "大塚（忍）",
      "会長": "大塚",
      "大塚": "大塚（健）",
      "飛（宮原）": "宮原",
      "飛（鎌田）": "鎌田",
      "飛（迫田）": "迫田",
      "開 (吉川)": "吉川",
    };

    const alias = Object.entries(aliases).find(
      ([key]) => normalizeUserName(key) === normalizeUserName(name)
    );

    targetName = alias?.[1] ?? name;

    // 「飛（○○）」は括弧内の名前を使用する。
    const flyingName = targetName.match(/^飛\s*[（(]\s*(.+?)\s*[）)]$/);

    if (flyingName) {
      targetName = flyingName[1] ?? targetName;
    }
  }

  return targetName;
}

export function resolveUser(
  sourceName: string | null | undefined,
  source: HistorySource,
  users: MigrationUser[]
): MigrationUser | null {
  const name = (sourceName ?? "").trim();
  const targetName = getTargetUserName(sourceName, source);

  if (targetName === null) {
    return null;
  }

  const normalizedTarget = normalizeUserName(targetName);

  const matchedUsers = users.filter(
    (user) => normalizeUserName(user.name) === normalizedTarget
  );

  if (matchedUsers.length === 1) {
    return matchedUsers[0] ?? null;
  }

  const key = `${source}:${name}`;
  unresolvedUsers.set(key, { source, name });

  return null;
}
