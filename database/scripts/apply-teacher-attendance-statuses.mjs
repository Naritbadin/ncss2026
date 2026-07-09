import fs from "node:fs";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

function sslConfig(url) {
  const sslMode = url.searchParams.get("ssl-mode");
  url.searchParams.delete("ssl-mode");
  const certPath = process.env.AIVEN_CA_CERT_PATH?.trim();
  const ca = certPath
    ? fs.readFileSync(certPath, "utf8").trim()
    : (process.env.AIVEN_CA_CERT || "").replace(/\\n/g, "\n").trim();
  return sslMode?.toUpperCase() === "REQUIRED"
    ? { ca, minVersion: "TLSv1.2", rejectUnauthorized: true }
    : undefined;
}

async function main() {
  const url = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({
    uri: url.toString(),
    ssl,
    multipleStatements: true,
  });
  const sql = fs.readFileSync(
    "database/migrations/012_teacher_attendance_statuses.sql",
    "utf8",
  );
  await connection.query(sql);
  const [rows] = await connection.query(
    `SELECT COLUMN_TYPE columnType
     FROM information_schema.columns
     WHERE table_schema=DATABASE()
       AND table_name='teacher_attendance'
       AND column_name='status'`,
  );
  console.log(JSON.stringify({ migrated: true, status: rows[0]?.columnType }));
  await connection.end();
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }));
  process.exit(1);
});
