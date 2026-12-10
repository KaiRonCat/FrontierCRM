import { Router } from "express";
import type { Request, Response } from "express";
import { pool } from "./postgres-conn.js";

const router = Router();

const MAX_COMPANIES = Math.min(
  26,
  Math.max(1, Math.floor(Number(process.env.GOOGLE_MAPS_MAX_COMPANIES) || 15))
);

const ROUTES_API_URL =
  "https://routes.googleapis.com/directions/v2:computeRoutes";

// 現在地
interface CurrentLocation {
  latitude: number;
  longitude: number;
}

// 訪問先
interface VisitCompany {
  id: string;
  name: string;
  address: string;
}

// Google Routes APIのレスポンス
interface GoogleRoute {
  distanceMeters: number;
  duration: string;
  optimizedIntermediateWaypointIndex?: number[];
}

interface GoogleRoutesResponse {
  routes?: GoogleRoute[];
}

// 最適ルート検索結果
interface RouteResult {
  companies: VisitCompany[];
  distanceMeters: number;
  durationSeconds: number;
}

// 現在地の確認
function isValidLocation(
  value: unknown
): value is CurrentLocation {
  if (!value || typeof value !== "object") {
    return false;
  }

  const location = value as CurrentLocation;

  return (
    typeof location.latitude === "number" &&
    typeof location.longitude === "number" &&
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude) &&
    location.latitude >= -90 &&
    location.latitude <= 90 &&
    location.longitude >= -180 &&
    location.longitude <= 180
  );
}

// Google Routes APIの移動時間を秒に変換
function parseDuration(value: string): number {
  const seconds = Number(
    value.replace(/s$/, "")
  );

  if (!Number.isFinite(seconds) || seconds < 0) {
    throw new Error("移動時間を取得できませんでした。");
  }

  return seconds;
}

// 会社情報を取得
async function loadCompanies(
  companyIds: string[]
): Promise<VisitCompany[]> {
  const result = await pool.query(
    `
    SELECT
      id,
      name,
      address1,
      address2
    FROM customer.companies
    WHERE id = ANY($1::bigint[])
      AND deleted_at IS NULL
    `,
    [companyIds]
  );

  return result.rows.map((row) => ({
    id: String(row.id),

    name:
      String(row.name ?? "").trim() ||
      "会社名未設定",

    address: [
      row.address1,
      row.address2,
    ]
      .map((value) => String(value ?? "").trim())
      .filter(Boolean)
      .join(" "),
  }));
}

// 指定した会社を最終訪問先として計算
async function computeRoute(
  apiKey: string,
  origin: CurrentLocation,
  destination: VisitCompany,
  intermediates: VisitCompany[]
): Promise<RouteResult> {
  const response = await fetch(ROUTES_API_URL, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",

      "X-Goog-Api-Key": apiKey,

      "X-Goog-FieldMask": [
        "routes.distanceMeters",
        "routes.duration",
        "routes.optimizedIntermediateWaypointIndex",
      ].join(","),
    },

    body: JSON.stringify({
      origin: {
        location: {
          latLng: {
            latitude: origin.latitude,
            longitude: origin.longitude,
          },
        },
      },

      destination: {
        address: destination.address,
      },

      intermediates: intermediates.map(
        (company) => ({
          address: company.address,
        })
      ),

      travelMode: "DRIVE",

      routingPreference: "TRAFFIC_UNAWARE",

      optimizeWaypointOrder:
        intermediates.length > 1,

      languageCode: "ja",

      regionCode: "jp",

      units: "METRIC",
    }),

    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(
      `Google Routes APIエラー: ${response.status}`
    );
  }

  const data =
    (await response.json()) as GoogleRoutesResponse;

  const route = data.routes?.[0];

  if (!route) {
    throw new Error(
      "訪問ルートを取得できませんでした。"
    );
  }

  let orderedCompanies: VisitCompany[];

  if (intermediates.length > 1) {
    const indexes =
      route.optimizedIntermediateWaypointIndex;

    if (
      !Array.isArray(indexes) ||
      indexes.length !== intermediates.length ||
      new Set(indexes).size !== intermediates.length ||
      indexes.some(
        (index) =>
          !Number.isInteger(index) ||
          index < 0 ||
          index >= intermediates.length
      )
    ) {
      throw new Error(
        "訪問順を取得できませんでした。"
      );
    }

    orderedCompanies = indexes.map(
      (index) => intermediates[index]!
    );
  } else {
    orderedCompanies = [...intermediates];
  }

  orderedCompanies.push(destination);

  if (
    !Number.isFinite(route.distanceMeters) ||
    route.distanceMeters < 0
  ) {
    throw new Error(
      "移動距離を取得できませんでした。"
    );
  }

  return {
    companies: orderedCompanies,

    distanceMeters: route.distanceMeters,

    durationSeconds: parseDuration(
      route.duration
    ),
  };
}

// 最適ルートを検索
async function findOptimalRoute(
  apiKey: string,
  origin: CurrentLocation,
  companies: VisitCompany[]
): Promise<RouteResult> {
  let bestRoute: RouteResult | null = null;

  // 各会社を最終訪問先として順番に計算
  for (const destination of companies) {
    const intermediates = companies.filter(
      (company) => company.id !== destination.id
    );

    const route = await computeRoute(
      apiKey,
      origin,
      destination,
      intermediates
    );

    // 移動時間を優先
    // 同じ時間の場合は移動距離を優先
    if (
      !bestRoute ||
      route.durationSeconds <
        bestRoute.durationSeconds ||
      (
        route.durationSeconds ===
          bestRoute.durationSeconds &&
        route.distanceMeters <
          bestRoute.distanceMeters
      )
    ) {
      bestRoute = route;
    }
  }

  if (!bestRoute) {
    throw new Error(
      "最適ルートを取得できませんでした。"
    );
  }

  return bestRoute;
}

// 最適ルート検索API
router.post(
  "/optimize",
  async (req: Request, res: Response) => {
    try {
      // 認証済みユーザーのみ利用可能
      if (!res.locals.userId) {
        res.status(401).json({
          error: "ログインが必要です。",
        });
        return;
      }

      const apiKey =
        process.env.GOOGLE_MAPS_API_KEY?.trim();

      if (!apiKey) {
        res.status(500).json({
          error:
            "Google Maps APIキーが設定されていません。",
        });
        return;
      }

      const {
        origin,
        companyIds,
      } = req.body ?? {};

      if (!isValidLocation(origin)) {
        res.status(400).json({
          error:
            "現在地を取得できませんでした。",
        });
        return;
      }

      if (
        !Array.isArray(companyIds) ||
        companyIds.length === 0
      ) {
        res.status(400).json({
          error:
            "訪問先の会社を選択してください。",
        });
        return;
      }

      const ids = [
        ...new Set<string>(
          companyIds.map(
            (id: unknown) => String(id)
          )
        ),
      ];

      if (
        ids.some(
          (id) => !/^[1-9]\d{0,17}$/.test(id)
        )
      ) {
        res.status(400).json({
          error: "会社IDが正しくありません。",
        });
        return;
      }

      if (ids.length > MAX_COMPANIES) {
        res.status(400).json({
          error:
            `ルート検索は最大${MAX_COMPANIES}社までです。`,
        });
        return;
      }

      const companies = await loadCompanies(ids);

      if (companies.length !== ids.length) {
        res.status(400).json({
          error:
            "取得できない会社が含まれています。",
        });
        return;
      }

      // 住所未登録の会社を確認
      const missingAddressCompanies =
        companies.filter(
          (company) => !company.address
        );

      if (missingAddressCompanies.length > 0) {
        res.status(400).json({
          error:
            "住所が登録されていない会社があります。",

          companies:
            missingAddressCompanies.map(
              (company) => company.name
            ),
        });
        return;
      }

      const result = await findOptimalRoute(
        apiKey,
        origin,
        companies
      );

      res.json({
        origin,

        companies: result.companies.map(
          (company, index) => ({
            order: index + 1,
            id: company.id,
            name: company.name,
            address: company.address,
          })
        ),

        distanceMeters:
          result.distanceMeters,

        durationSeconds:
          result.durationSeconds,
      });
    } catch (error) {
      console.error(
        "最適ルート検索エラー:",
        error
      );

      res.status(502).json({
        error:
          "最適ルートを取得できませんでした。",
      });
    }
  }
);

export default router;
