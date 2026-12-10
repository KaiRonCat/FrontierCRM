import {
  computed,
  ref,
  type Ref,
  type ComputedRef,
} from "vue";

import type {
  Company,
} from "./useCompanySearch";

export type SortDirection = "asc" | "desc";

export function useCompanySort(
  companies: Ref<Company[]> | ComputedRef<Company[]>,
  formatCell: (
    value: unknown,
    key: string
  ) => string
) {
  // 並び替え対象の列
  const sortKey = ref("");

  // 並び替え方向
  const sortDirection = ref<SortDirection>("asc");

  // 日本語・数値対応の比較処理
  const collator = new Intl.Collator("ja", {
    numeric: true,
    sensitivity: "base",
  });

  // 並び替え条件を変更
  function changeSort(
    key: string,
    direction: SortDirection
  ): void {
    sortKey.value = key;
    sortDirection.value = direction;
  }

  // 検索結果全体を並び替え
  const sortedCompanies = computed(() => {
    const key = sortKey.value;

    if (!key) {
      return companies.value;
    }

    const direction =
      sortDirection.value === "asc" ? 1 : -1;

    return companies.value
      .map((company) => ({
        company,
        value: String(
          formatCell(company[key], key) ?? ""
        ).trim(),
      }))
      .sort((a, b) => {
        // 空欄は昇順・降順ともに最後
        const emptyA =
          a.value === "" || a.value === "－";

        const emptyB =
          b.value === "" || b.value === "－";

        if (emptyA && emptyB) return 0;
        if (emptyA) return 1;
        if (emptyB) return -1;

        return (
          collator.compare(a.value, b.value) *
          direction
        );
      })
      .map((item) => item.company);
  });

  return {
    sortKey,
    sortDirection,
    sortedCompanies,
    changeSort,
  };
}
