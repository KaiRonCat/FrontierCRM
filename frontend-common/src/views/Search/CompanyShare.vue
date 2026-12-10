<script setup lang="ts">
import { computed, ref, watch } from "vue";

import type {
  Company,
  Software,
} from "../../composables/useCompanySearch";

import "./CompanyShare.css";

type ShareTab = "maintenance" | "body";

const props = defineProps<{
  companies: Company[];
  softwareMaster: Software[];
}>();

const emit = defineEmits<{
  (event: "close"): void;
}>();

const activeTab = ref<ShareTab>("maintenance");
const excludedOpen = ref(false);

watch(activeTab, () => {
  excludedOpen.value = false;
});

// 整備・鈑金別のソフトウェアマスター
const targetSoftware = computed(() =>
  props.softwareMaster
    .filter((item) => {
      const purpose = item.purpose;

      if (activeTab.value === "maintenance") {
        return (
          purpose.includes("整備") ||
          purpose.includes("両方")
        );
      }

      return (
        purpose.includes("鈑金") ||
        purpose.includes("板金") ||
        purpose.includes("両方")
      );
    })
    .sort(
      (a, b) =>
        a.sort_no - b.sort_no ||
        a.name_short.localeCompare(
          b.name_short,
          "ja"
        )
    )
);

// 会社のソフトウェアID
function getSoftwareId(company: Company): string {
  const id =
    activeTab.value === "maintenance"
      ? company.software_id
      : company.b_software_id;

  return String(id ?? "").trim();
}

// ソフトウェア別集計
const statistics = computed(() => {
  const counts = new Map<string, number>();

  const validIds = new Set(
    targetSoftware.value
      .filter(
        (item) =>
          item.group_code === 1 ||
          item.group_code === 2
      )
      .map((item) => String(item.id))
  );

  const excluded: Company[] = [];

  for (const company of props.companies) {
    const id = getSoftwareId(company);

    if (!id || !validIds.has(id)) {
      excluded.push(company);
      continue;
    }

    counts.set(
      id,
      (counts.get(id) ?? 0) + 1
    );
  }

  const rows = targetSoftware.value.map(
    (item) => ({
      id: String(item.id),
      maker: item.maker ?? "",
      name_short: item.name_short,
      group_code: item.group_code,
      count: counts.get(String(item.id)) ?? 0,
    })
  );

  const group1 = rows.filter(
    (item) => item.group_code === 1
  );

  const group2 = rows.filter(
    (item) => item.group_code === 2
  );

  const installedTotal = group1.reduce(
    (total, item) => total + item.count,
    0
  );

  const otherTotal = group2.reduce(
    (total, item) => total + item.count,
    0
  );

  const grandTotal =
    installedTotal + otherTotal;

  return {
    group1,
    group2,
    installedTotal,
    grandTotal,
    excluded,
  };
});

// 左右2列の折り返し位置
// 導入計・全体合計・集計対象外を含めて計算
const splitIndex = computed(() => {
  const group1Count =
    statistics.value.group1.length;

  const group2Count =
    statistics.value.group2.length;

  const totalRows =
    group1Count + group2Count + 3;

  return Math.min(
    group1Count,
    Math.floor(totalRows / 2)
  );
});

// 左側のソフトウェア一覧
const leftSoftware = computed(() =>
  statistics.value.group1.slice(
    0,
    splitIndex.value
  )
);

// 右側のソフトウェア一覧
const rightSoftware = computed(() =>
  statistics.value.group1.slice(
    splitIndex.value
  )
);

// パーセント表示
function percent(
  count: number,
  total: number
): string {
  if (total === 0) {
    return "0.0%";
  }

  return `${(
    (count / total) * 100
  ).toFixed(1)}%`;
}

// 件数表示
function formatCount(value: number): string {
  return value.toLocaleString("ja-JP");
}

// 集計対象外のソフト情報
function getExcludedSoftware(
  company: Company
): string {
  const id = getSoftwareId(company);

  if (!id) {
    return "未設定";
  }

  const software = props.softwareMaster.find(
    (item) => String(item.id) === id
  );

  return software?.name_short || id;
}
</script>

<template>
  <section class="company-share">

    <div class="company-share-header">

      <h2 class="company-share-title">
        シェア率
      </h2>

      <button
        type="button"
        class="company-share-back"
        @click="emit('close')"
      >
        検索一覧に戻る
      </button>

    </div>

    <!-- 整備・鈑金タブ -->
    <div
      class="company-share-tabs"
      role="tablist"
      aria-label="ソフトウェア区分"
    >

      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'maintenance'"
        :class="{
          'is-active': activeTab === 'maintenance'
        }"
        @click="activeTab = 'maintenance'"
      >
        整備ソフト
      </button>

      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'body'"
        :class="{
          'is-active': activeTab === 'body'
        }"
        @click="activeTab = 'body'"
      >
        鈑金ソフト
      </button>

    </div>

    <div class="company-share-content">

      <!-- 左右2列表示 -->
      <div
        class="company-share-grid"
        :class="{
          'is-single': leftSoftware.length === 0
        }"
      >

        <!-- 左側一覧 -->
        <div
          v-if="leftSoftware.length > 0"
          class="company-share-table-wrap company-share-left"
        >

          <table class="company-share-table">

            <colgroup>
              <col class="company-share-left-col-maker" />
              <col class="company-share-left-col-name" />
              <col class="company-share-left-col-count" />
              <col class="company-share-left-col-percent" />
            </colgroup>

            <thead>
              <tr>
                <th>メーカー名</th>
                <th>略称</th>
                <th class="is-number">件数</th>
                <th class="is-number">導入比率</th>
              </tr>
            </thead>

            <tbody>

              <!-- group_code = 1 前半 -->
              <tr
                v-for="item in leftSoftware"
                :key="item.id"
              >
                <td>{{ item.maker }}</td>

                <td>{{ item.name_short }}</td>

                <td class="is-number">
                  {{ formatCount(item.count) }}
                </td>

                <td class="is-number">
                  {{
                    percent(
                      item.count,
                      statistics.installedTotal
                    )
                  }}
                </td>
              </tr>

            </tbody>

          </table>

        </div>

        <!-- 右側一覧 -->
        <div
          class="company-share-table-wrap company-share-right"
        >

          <table class="company-share-table">

            <colgroup>
              <col class="company-share-col-maker" />
              <col class="company-share-col-name" />
              <col class="company-share-col-count" />
              <col class="company-share-col-percent" />
              <col class="company-share-col-percent" />
            </colgroup>

            <thead>
              <tr>
                <th>メーカー名</th>
                <th>略称</th>
                <th class="is-number">件数</th>
                <th class="is-number">導入比率</th>
                <th class="is-number">全体比率</th>
              </tr>
            </thead>

            <tbody>

              <!-- group_code = 1 後半 -->
              <tr
                v-for="item in rightSoftware"
                :key="item.id"
              >
                <td>{{ item.maker }}</td>

                <td>{{ item.name_short }}</td>

                <td class="is-number">
                  {{ formatCount(item.count) }}
                </td>

                <td class="is-number">
                  {{
                    percent(
                      item.count,
                      statistics.installedTotal
                    )
                  }}
                </td>

                <td></td>
              </tr>

              <!-- 導入計 -->
              <tr class="company-share-subtotal">
                <td></td>

                <td>導入計</td>

                <td class="is-number">
                  {{
                    formatCount(
                      statistics.installedTotal
                    )
                  }}
                </td>

                <td class="is-number">
                  {{
                    percent(
                      statistics.installedTotal,
                      statistics.installedTotal
                    )
                  }}
                </td>

                <td class="is-number">
                  {{
                    percent(
                      statistics.installedTotal,
                      statistics.grandTotal
                    )
                  }}
                </td>
              </tr>

              <!-- group_code = 2 -->
              <tr
                v-for="item in statistics.group2"
                :key="item.id"
              >
                <td>{{ item.maker }}</td>

                <td>{{ item.name_short }}</td>

                <td class="is-number">
                  {{ formatCount(item.count) }}
                </td>

                <td></td>

                <td class="is-number">
                  {{
                    percent(
                      item.count,
                      statistics.grandTotal
                    )
                  }}
                </td>
              </tr>

              <!-- 全体合計 -->
              <tr class="company-share-total">
                <td></td>

                <td>全体合計</td>

                <td class="is-number">
                  {{
                    formatCount(
                      statistics.grandTotal
                    )
                  }}
                </td>

                <td></td>

                <td class="is-number">
                  {{
                    percent(
                      statistics.grandTotal,
                      statistics.grandTotal
                    )
                  }}
                </td>
              </tr>

              <!-- 集計対象外 -->
              <tr class="company-share-excluded">
                <td></td>

                <td>
                  <button
                    type="button"
                    class="company-share-excluded-link"
                    :aria-expanded="excludedOpen"
                    @click="excludedOpen = !excludedOpen"
                  >
                    集計対象外
                  </button>
                </td>

                <td class="is-number">
                  {{
                    formatCount(
                      statistics.excluded.length
                    )
                  }}
                </td>

                <td></td>
                <td></td>
              </tr>

            </tbody>

          </table>

        </div>

      </div>

      <!-- 集計対象外一覧 -->
      <section
        v-if="excludedOpen"
        class="company-share-excluded-list"
      >

        <div class="company-share-excluded-header">

          <h3>
            集計対象外一覧
            （{{ statistics.excluded.length }}件）
          </h3>

          <button
            type="button"
            class="company-share-back"
            @click="excludedOpen = false"
          >
            閉じる
          </button>

        </div>

        <div class="company-share-table-wrap">

          <table class="company-share-table">

            <thead>
              <tr>
                <th>会社名</th>
                <th>ソフト情報</th>
              </tr>
            </thead>

            <tbody>

              <tr
                v-for="company in statistics.excluded"
                :key="company.id"
              >
                <td>
                  {{ company.name || "会社名未設定" }}
                </td>

                <td>
                  {{ getExcludedSoftware(company) }}
                </td>
              </tr>

              <tr
                v-if="statistics.excluded.length === 0"
              >
                <td colspan="2">
                  集計対象外の会社はありません。
                </td>
              </tr>

            </tbody>

          </table>

        </div>

      </section>

    </div>

  </section>
</template>
