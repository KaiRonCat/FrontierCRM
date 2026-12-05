import "dotenv/config";

import express from "express";
import { requireAdmin } from "./admin-auth.js";
import employeesRouter from "./employees.js";
import companiesRouter from "./companies.js";
import userDataRouter from "./user-data.js";
import salesAreasRouter from "./sales-areas.js";
import softwareRouter from "./software.js";
import dealerMasterRouter from "./dealer-master.js";
import dashboardRouter from "./dashboard.js";
import deliveryCategoriesRouter from "./delivery-categories.js";

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const PORT = Number(process.env.PORT ?? 3200);

const currentDir = dirname(fileURLToPath(import.meta.url));
const frontendDistPath = resolve(
  currentDir,
  "../../frontend-common/dist"
);

app.use(express.json());

// 本番環境の /admin-api 接頭辞を取り除く
app.use((req, _res, next) => {
  if (req.url.startsWith("/admin-api/")) {
    req.url = req.url.replace(/^\/admin-api/, "");
  }
  next();
});

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "Frontier CRM PostgreSQL API",
  });
});

app.get("/admin-test", requireAdmin, (_req, res) => {
  res.json({
    status: "ok",
    message: "Administrator authentication successful.",
  });
});

// 社員管理API
app.use("/employees", employeesRouter);

// 会社情報API
app.use("/companies", companiesRouter);

// 社員別設定・ログイン／ログアウト履歴API
app.use("/", userDataRouter);

// 営業地区割API
app.use("/sales-areas", salesAreasRouter);

// ソフトウェアAPI
app.use("/software", softwareRouter);

// 販売店・営業所API
app.use("/dealer-master", dealerMasterRouter);

// ダッシュボードAPI
app.use("/dashboard", dashboardRouter);

// 納品区分マスターAPI
app.use("/delivery-categories", deliveryCategoriesRouter);

// フロントエンドの静的ファイル配信
app.use(express.static(frontendDistPath));

// Vue Router等の画面URLに対応
app.get("/{*splat}", (_req, res) => {
  res.sendFile(resolve(frontendDistPath, "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `Frontier CRM PostgreSQL API started: http://0.0.0.0:${PORT}`
  );
});