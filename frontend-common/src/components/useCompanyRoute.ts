import { ref } from "vue";

import {
  optimizeRoute,
  type RouteOrigin,
  type RouteSearchResult,
} from "../data/adminApi";

// ==================================================
// 最適ルート検索
// ==================================================

export function useCompanyRoute() {
  const isSearching = ref(false);
  const errorMessage = ref("");
  const statusMessage = ref("");

  const routeResult =
    ref<RouteSearchResult | null>(null);

  // 現在地取得
  function getCurrentLocation(): Promise<RouteOrigin> {
    return new Promise((resolve, reject) => {
      if (!window.isSecureContext) {
        reject(
          new Error(
            "現在地の取得にはHTTPS接続が必要です。"
          )
        );
        return;
      }

      if (!navigator.geolocation) {
        reject(
          new Error(
            "このブラウザは現在地取得に対応していません。"
          )
        );
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
        },

        (error) => {
          switch (error.code) {
            case 1:
              reject(
                new Error(
                  "位置情報の利用を許可してください。"
                )
              );
              break;

            case 2:
              reject(
                new Error(
                  "現在地を取得できませんでした。"
                )
              );
              break;

            case 3:
              reject(
                new Error(
                  "現在地の取得がタイムアウトしました。"
                )
              );
              break;

            default:
              reject(
                new Error(
                  "位置情報の取得に失敗しました。"
                )
              );
          }
        },

        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 30000,
        }
      );
    });
  }

  // 最適ルート検索
  async function searchRoute(
    companyIds: string[]
  ): Promise<boolean> {
    if (isSearching.value) {
      return false;
    }

    errorMessage.value = "";
    statusMessage.value = "";
    routeResult.value = null;

    const ids = [...new Set(companyIds)];

    if (ids.length === 0) {
      errorMessage.value =
        "訪問先の会社を選択してください。";

      return false;
    }

    isSearching.value = true;

    try {
      statusMessage.value =
        "現在地を取得しています...";

      const origin = await getCurrentLocation();

      statusMessage.value =
        "最適ルートを計算しています...";

      routeResult.value = await optimizeRoute(
        origin,
        ids
      );

      return true;
    } catch (error) {
      console.error(
        "最適ルート検索エラー:",
        error
      );

      errorMessage.value =
        error instanceof Error
          ? error.message
          : "最適ルート検索に失敗しました。";

      return false;
    } finally {
      isSearching.value = false;
      statusMessage.value = "";
    }
  }

  // 移動距離の表示
  function formatDistance(
    distanceMeters: number
  ): string {
    if (distanceMeters < 1000) {
      return `${Math.round(distanceMeters)} m`;
    }

    return `${(
      distanceMeters / 1000
    ).toFixed(1)} km`;
  }

  // 移動時間の表示
  function formatDuration(
    durationSeconds: number
  ): string {
    const totalMinutes = Math.ceil(
      durationSeconds / 60
    );

    const hours = Math.floor(
      totalMinutes / 60
    );

    const minutes = totalMinutes % 60;

    if (hours === 0) {
      return `${minutes}分`;
    }

    return `${hours}時間${minutes}分`;
  }

  // Google MapsのURLを作成
  function createGoogleMapsUrl(
    origin: string,
    destination: string,
    waypoints: string[]
  ): string {
    const params = new URLSearchParams({
      api: "1",
      origin,
      destination,
      travelmode: "driving",
    });

    if (waypoints.length > 0) {
      params.set(
        "waypoints",
        waypoints.join("|")
      );
    }

    return (
      "https://www.google.com/maps/dir/?" +
      params.toString()
    );
  }

  // Google Mapsの経由地数制限に合わせて分割
  function getGoogleMapsUrls(): string[] {
    const result = routeResult.value;

    if (!result || result.companies.length === 0) {
      return [];
    }

    // スマートフォンのブラウザにも対応
    const maxStopsPerRoute = 4;

    const urls: string[] = [];

    let origin =
      `${result.origin.latitude},` +
      `${result.origin.longitude}`;

    for (
      let index = 0;
      index < result.companies.length;
      index += maxStopsPerRoute
    ) {
      const companies = result.companies.slice(
        index,
        index + maxStopsPerRoute
      );

      const destination =
        companies[companies.length - 1];

      if (!destination) {
        continue;
      }

      const waypoints = companies
        .slice(0, -1)
        .map((company) => company.address);

      const url = createGoogleMapsUrl(
        origin,
        destination.address,
        waypoints
      );

      urls.push(url);

      // 次の区間は前の区間の最終訪問先から出発
      origin = destination.address;
    }

    return urls;
  }

  // 指定区間をGoogle Mapsで開く
  function openGoogleMaps(
    routeIndex: number = 0
  ): void {
    const urls = getGoogleMapsUrls();

    const url = urls[routeIndex];

    if (!url) {
      return;
    }

    if (url.length > 2048) {
      errorMessage.value =
        "Google MapsのURLが長すぎます。";

      return;
    }

    window.open(
      url,
      "_blank",
      "noopener,noreferrer"
    );
  }

  // 検索結果の初期化
  function clearRoute(): void {
    if (isSearching.value) {
      return;
    }

    routeResult.value = null;
    errorMessage.value = "";
    statusMessage.value = "";
  }

  return {
    isSearching,
    errorMessage,
    statusMessage,
    routeResult,

    getCurrentLocation,
    searchRoute,
    formatDistance,
    formatDuration,
    getGoogleMapsUrls,
    openGoogleMaps,
    clearRoute,
  };
}
