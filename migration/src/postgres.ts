import pg from "pg";
import { config } from "./config.js";

const { Pool } = pg;

export const postgres = new Pool({
  host: config.targetDb.host,
  port: config.targetDb.port,
  user: config.targetDb.user,
  password: config.targetDb.password,
  database: config.targetDb.database,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});