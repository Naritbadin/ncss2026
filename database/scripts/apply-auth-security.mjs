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
  const sql = fs.readFileSync(
    "database/migrations/002_auth_security.sql",
    "utf8",
  );
  const databaseUrl = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(databaseUrl);
  const connection = await mysql.createConnection({
    uri: databaseUrl.toString(),
    multipleStatements: true,
    ssl,
  });

  const [columns] = await connection.query(
    `SELECT COUNT(*) AS count
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
      AND table_name = 'users'
      AND column_name = 'session_version'`,
  );

  if (Number(columns[0].count) === 0) {
    await connection.query(
      `ALTER TABLE users
       ADD COLUMN session_version INT UNSIGNED NOT NULL DEFAULT 0`,
    );
  }

  await connection.query(sql);
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS users FROM users`,
  );

  console.log(JSON.stringify({ migrated: true, users: rows[0].users }));
  await connection.end();
}

main().catch((error) => {
  console.error(
    JSON.stringify({ migrated: false, code: error.code, message: error.message }),
  );
  process.exit(1);
});
