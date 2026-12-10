// ==================================================
// Google Maps URL連携（API不使用）
// ==================================================

export function useGoogleMaps() {

  // Google Mapsのルート検索画面を開く
  function openGoogleMaps(
    companyNames: string[]
  ): void {

    const names = companyNames
      .map((name) => name.trim())
      .filter(Boolean);

    if (names.length === 0) {
      window.alert(
        "訪問先の会社を選択してください。"
      );
      return;
    }

    // Google Maps URL連携の訪問先上限
    const isMobile =
      /Android|iPhone|iPad|iPod/i.test(
        navigator.userAgent
      );

    const maxCompanies = isMobile ? 4 : 10;

    if (names.length > maxCompanies) {
      window.alert(
        `Google Mapsへの連携は最大${maxCompanies}社までです。`
      );
      return;
    }

    // 最後の会社を到着地点に設定
    const destination = names[names.length - 1]!;

    // それ以外の会社を経由地に設定
    const waypoints = names.slice(0, -1);

    const params = new URLSearchParams({
      api: "1",
      destination,
      travelmode: "driving",
    });

    if (waypoints.length > 0) {
      params.set(
        "waypoints",
        waypoints.join("|")
      );
    }

    // 出発地点を省略し、
    // Google Maps側で現在地を取得
    const url =
      "https://www.google.com/maps/dir/?" +
      params.toString();

    if (url.length > 2048) {
      window.alert(
        "Google Mapsへの連携文字数が上限を超えています。"
      );
      return;
    }

    window.open(
      url,
      "_blank",
      "noopener,noreferrer"
    );
  }

  return {
    openGoogleMaps,
  };
}
