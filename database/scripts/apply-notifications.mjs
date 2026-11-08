import fs from "node:fs";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const url = new URL(process.env.DATABASE_URL);
  const sslMode = url.searchParams.get("ssl-mode");
  url.searchParams.delete("ssl-mode");
  const certPath = process.env.DATABASE_CA_CERT_PATH?.trim();
  const ca = certPath
    ? fs.readFileSync(certPath, "utf8").trim()
    : (process.env.DATABASE_CA_CERT || "").replace(/\\n/g, "\n").trim();
  if (sslMode?.toUpperCase() === "REQUIRED" && !ca) throw new Error("Database CA certificate is required");
  const connection = await mysql.createConnection({
    multipleStatements: true,
    ssl: sslMode?.toUpperCase() === "REQUIRED" ? { ca, minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined,
    uri: url.toString(),
  });
  try {
    await connection.query(fs.readFileSync(new URL("../migrations/036_notifications.sql", import.meta.url), "utf8"));
    console.log(JSON.stringify({ migrated: true, policy: "notifications" }));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }));
  process.exit(1);
});
