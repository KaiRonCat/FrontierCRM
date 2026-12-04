
import express from "express";
import { adminAuth } from "./firebase.js";
import { requireAdmin } from "./admin-auth.js";
import employeesRouter from "./employees.js";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const PORT = Number(process.env.PORT ?? 3100);

const currentDir = dirname(fileURLToPath(import.meta.url));
const frontendDistPath = resolve(currentDir, "../../frontend/dist");

app.use(express.json());

// 本番環境の /admin-api 接頭辞を取り除く
app.use((req, _res, next) => {
  if (req.url.startsWith("/admin-api/")) {
    req.url = req.url.replace(/^\/admin-api/, "");
  }
  next();
});

// 動作確認
app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "Frontier CRM Admin API",
    firebase: adminAuth ? "initialized" : "error",
  });
});

// 管理者認証テスト
app.get("/admin-test", requireAdmin, (_req, res) => {
  res.json({
    status: "ok",
    message: "Administrator authentication successful.",
  });
});

// 社員管理API
app.use("/employees", employeesRouter);

// フロントエンドの静的ファイル配信
app.use(express.static(frontendDistPath));

// Vue Router等の画面URLに対応
app.get("/{*splat}", (_req, res) => {
  res.sendFile(resolve(frontendDistPath, "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Frontier CRM started: http://0.0.0.0:${PORT}`);
  console.log("Firebase Admin SDK initialized.");
});
