import mysql from "mysql2/promise";
import { config } from "./config.js";

// 旧MySQL：顧客データベース
export const customerDb = mysql.createPool({
  host: config.sourceDb.host,
  port: config.sourceDb.port,
  user: config.sourceDb.user,
  password: config.sourceDb.password,
  database: config.sourceDb.customerDatabase,
  waitForConnections: true,
  connectionLimit: 5,
  charset: "utf8mb4",
});

// 旧MySQL：営業データベース
export const salesDb = mysql.createPool({
  host: config.sourceDb.host,
  port: config.sourceDb.port,
  user: config.sourceDb.user,
  password: config.sourceDb.password,
  database: config.sourceDb.salesDatabase,
  waitForConnections: true,
  connectionLimit: 5,
  charset: "utf8mb4",
});

// ローカルMySQL：名寄せ結果
export const mappingDb = mysql.createPool({
  host: config.mappingDb.host,
  port: config.mappingDb.port,
  user: config.mappingDb.user,
  password: config.mappingDb.password,
  database: config.mappingDb.database,
  waitForConnections: true,
  connectionLimit: 5,
  charset: "utf8mb4",
});