import fs from "node:fs";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

function sslConfig(url) {
  const sslMode = url.searchParams.get("ssl-mode");
  url.searchParams.delete("ssl-mode");
  if (sslMode?.toUpperCase() !== "REQUIRED") return undefined;

  const certPath = process.env.DATABASE_CA_CERT_PATH?.trim();
  const ca = certPath
    ? fs.readFileSync(certPath, "utf8").trim()
    : (process.env.DATABASE_CA_CERT || "").replace(/\\n/g, "\n").trim();
  if (!ca) throw new Error("DATABASE_CA_CERT or DATABASE_CA_CERT_PATH is required when ssl-mode=REQUIRED");
  return { ca, minVersion: "TLSv1.2", rejectUnauthorized: true };
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const url = new URL(process.env.DATABASE_URL);
  const source = new URL("../migrations/022_calendar_event_daily_dismissals.sql", import.meta.url);
  const connection = await mysql.createConnection({
    multipleStatements: true,
    ssl: sslConfig(url),
    uri: url.toString(),
  });

  try {
    await connection.query(fs.readFileSync(source, "utf8"));
    console.log(JSON.stringify({ migrated: true, policy: "calendar_event_daily_dismissals" }, null, 2));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }, null, 2));
  process.exit(1);
});
