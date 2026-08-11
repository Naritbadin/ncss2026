import mysql from "mysql2/promise";
import { readFileSync } from "node:fs";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

const parsedUrl = new URL(databaseUrl);
const sslMode = parsedUrl.searchParams.get("ssl-mode");
parsedUrl.searchParams.delete("ssl-mode");

function getDatabaseCaCert() {
  const inlineCert = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n").trim();
  const certPath = process.env.DATABASE_CA_CERT_PATH?.trim();
  const cert = certPath ? readFileSync(certPath, "utf8").trim() : inlineCert;

  if (!cert) {
    throw new Error(
      "DATABASE_CA_CERT or DATABASE_CA_CERT_PATH is required when ssl-mode=REQUIRED",
    );
  }

  if (
    !cert.includes("-----BEGIN CERTIFICATE-----") ||
    !cert.includes("-----END CERTIFICATE-----")
  ) {
    throw new Error("Database CA certificate is incomplete or invalid");
  }

  return cert;
}

const databaseCaCert =
  sslMode?.toUpperCase() === "REQUIRED" ? getDatabaseCaCert() : undefined;
const configuredConnectTimeout = Number(process.env.MYSQL_CONNECT_TIMEOUT_MS ?? 5_000);
const connectTimeout = Number.isFinite(configuredConnectTimeout) && configuredConnectTimeout > 0
  ? configuredConnectTimeout
  : 5_000;

declare global {
  var mysqlPool: mysql.Pool | undefined;
}

const pool =
  globalThis.mysqlPool ??
  mysql.createPool({
    uri: parsedUrl.toString(),
    connectTimeout,
    connectionLimit: Number(process.env.MYSQL_CONNECTION_LIMIT ?? 3),
    maxIdle: Number(process.env.MYSQL_MAX_IDLE ?? 3),
    idleTimeout: 60_000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    waitForConnections: true,
    namedPlaceholders: true,
    ssl:
      sslMode?.toUpperCase() === "REQUIRED"
        ? {
            ca: databaseCaCert || undefined,
            minVersion: "TLSv1.2",
            rejectUnauthorized: true,
          }
        : undefined,
  });

globalThis.mysqlPool = pool;

export const db = pool;
