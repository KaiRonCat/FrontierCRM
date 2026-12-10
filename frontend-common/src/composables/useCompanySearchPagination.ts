import {
  computed,
  ref,
  watch,
  type Ref,
  type ComputedRef,
} from "vue";

import type {
  Company,
} from "./useCompanySearch";

export function useCompanySearchPagination(
  filteredCompanies: Ref<Company[]> | ComputedRef<Company[]>
) {
  // 選択状態
  const selectedCompanyIds = ref<string[]>([]);

  // ページ管理
  const pageSize = ref(50);
  const currentPage = ref(1);

  // 総ページ数
  const totalPages = computed(() =>
    Math.max(
      1,
      Math.ceil(
        filteredCompanies.value.length / pageSize.value
      )
    )
  );

  // 現在のページに表示する会社
  const paginatedCompanies = computed(() => {
    const startIndex =
      (currentPage.value - 1) * pageSize.value;

    return filteredCompanies.value.slice(
      startIndex,
      startIndex + pageSize.value
    );
  });

  // 表示開始件数
  const displayStart = computed(() =>
    filteredCompanies.value.length === 0
      ? 0
      : (currentPage.value - 1) * pageSize.value + 1
  );

  // 表示終了件数
  const displayEnd = computed(() =>
    Math.min(
      currentPage.value * pageSize.value,
      filteredCompanies.value.length
    )
  );

  // 現在のページの全選択・全解除
  const allFilteredSelected = computed({
    get: () =>
      paginatedCompanies.value.length > 0 &&
      paginatedCompanies.value.every(
        (company) =>
          selectedCompanyIds.value.includes(company.id)
      ),

    set: (checked: boolean) => {
      const visibleIds =
        paginatedCompanies.value.map(
          (company) => company.id
        );

      if (checked) {
        selectedCompanyIds.value = [
          ...new Set([
            ...selectedCompanyIds.value,
            ...visibleIds,
          ]),
        ];
      } else {
        selectedCompanyIds.value =
          selectedCompanyIds.value.filter(
            (id) => !visibleIds.includes(id)
          );
      }
    },
  });

  // 表示件数変更時は先頭ページに戻る
  watch(pageSize, () => {
    currentPage.value = 1;
  });

  // 表示件数の検証
  function changePageSize(): void {
    const value = Number(pageSize.value);

    if (!Number.isFinite(value) || value < 1) {
      pageSize.value = 50;
      return;
    }

    pageSize.value = Math.floor(value);
  }

  // 前のページ
  function previousPage(): void {
    if (currentPage.value > 1) {
      currentPage.value--;
    }
  }

  // 次のページ
  function nextPage(): void {
    if (currentPage.value < totalPages.value) {
      currentPage.value++;
    }
  }

  // 選択を一括解除
  function clearCompanySelection(): void {
    selectedCompanyIds.value = [];
  }

  // ページ・選択状態の初期化
  function resetPagination(): void {
    selectedCompanyIds.value = [];
    currentPage.value = 1;
  }

  return {
    selectedCompanyIds,
    pageSize,
    currentPage,
    totalPages,
    paginatedCompanies,
    displayStart,
    displayEnd,
    allFilteredSelected,
    changePageSize,
    previousPage,
    nextPage,
    clearCompanySelection,
    resetPagination,
  };
}
