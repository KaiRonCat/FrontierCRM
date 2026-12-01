import "dotenv/config";

import { Pool } from "pg";

const host = process.env.TARGET_DB_HOST;
const port = Number(process.env.TARGET_DB_PORT ?? 5432);
const database = process.env.TARGET_DB_DATABASE;
const user = process.env.TARGET_DB_USER;
const password = process.env.TARGET_DB_PASSWORD;

if (!host || !database || !user || !password) {
  throw new Error(
    "PostgreSQL connection settings are missing."
  );
}

if (!Number.isInteger(port) || port <= 0) {
  throw new Error("Invalid TARGET_DB_PORT.");
}

// PostgreSQL接続プール
export const pool = new Pool({
  host,
  port,
  database,
  user,
  password,
});