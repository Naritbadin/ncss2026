import fs from "node:fs";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const url = new URL(process.env.DATABASE_URL);
const sslMode = url.searchParams.get("ssl-mode");
url.searchParams.delete("ssl-mode");
const certPath = process.env.AIVEN_CA_CERT_PATH?.trim();
const ca = certPath
  ? fs.readFileSync(certPath, "utf8").trim()
  : (process.env.AIVEN_CA_CERT || "").replace(/\\n/g, "\n").trim();
const connection = await mysql.createConnection({
  uri: url.toString(),
  multipleStatements: true,
  ssl: sslMode?.toUpperCase() === "REQUIRED" ? { ca, minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined,
});
try {
  await connection.query(fs.readFileSync("database/migrations/004_school_calendar.sql", "utf8"));
  const [rows] = await connection.query(`SELECT COUNT(*) holidays FROM school_calendar WHERE YEAR(calendar_date)=2026 AND day_type='holiday'`);
  console.log(JSON.stringify({ migrated: true, holidays2026: rows[0].holidays }));
} finally { await connection.end(); }
