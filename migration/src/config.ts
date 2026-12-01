import dotenv from "dotenv";

dotenv.config();

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`環境変数 ${name} が設定されていません。`);
  }
  return value;
}

export const config = {
  sourceDb: {
    host: required("SOURCE_DB_HOST"),
    port: Number(process.env.SOURCE_DB_PORT || 3306),
    user: required("SOURCE_DB_USER"),
    password: required("SOURCE_DB_PASSWORD"),
    customerDatabase: required("SOURCE_CUSTOMER_DATABASE"),
    salesDatabase: required("SOURCE_SALES_DATABASE"),
  },

  mappingDb: {
    host: required("MAPPING_DB_HOST"),
    port: Number(process.env.MAPPING_DB_PORT || 3306),
    user: required("MAPPING_DB_USER"),
    password: required("MAPPING_DB_PASSWORD"),
    database: required("MAPPING_DB_DATABASE"),
  },

  targetDb: {
    host: required("TARGET_DB_HOST"),
    port: Number(process.env.TARGET_DB_PORT || 5432),
    user: required("TARGET_DB_USER"),
    password: required("TARGET_DB_PASSWORD"),
    database: required("TARGET_DB_DATABASE"),
  },

  firebase: {
    projectId: required("FIREBASE_PROJECT_ID"),
    serviceAccountPath: required("FIREBASE_SERVICE_ACCOUNT_PATH"),
  },
};