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

async function columnExists(connection, table, column) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS count FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [table, column],
  );
  return Number(rows[0].count) > 0;
}

async function addColumn(connection, table, column, definition) {
  if (await columnExists(connection, table, column)) {
    return false;
  }
  await connection.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  return true;
}

async function main() {
  const url = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({
    uri: url.toString(),
    ssl,
  });

  const columns = [
    ["students", "nickname", "VARCHAR(80) NULL"],
    ["students", "email", "VARCHAR(120) NULL"],
    ["students", "talent", "VARCHAR(255) NULL"],
    ["students", "older_brother_count", "TINYINT UNSIGNED NULL"],
    ["students", "younger_brother_count", "TINYINT UNSIGNED NULL"],
    ["students", "older_sister_count", "TINYINT UNSIGNED NULL"],
    ["students", "younger_sister_count", "TINYINT UNSIGNED NULL"],
    ["students", "siblings_studying_count", "TINYINT UNSIGNED NULL"],
    ["students", "family_monthly_income", "DECIMAL(10,2) NULL"],
    ["students", "parents_marital_status", "VARCHAR(80) NULL"],
    ["student_addresses", "house_registration_code", "VARCHAR(50) NULL"],
    ["student_addresses", "phone_number", "VARCHAR(20) NULL"],
    ["student_addresses", "travel_time_minutes", "SMALLINT UNSIGNED NULL"],
    ["student_addresses", "travel_cost_baht", "DECIMAL(10,2) NULL"],
  ];

  const addedColumns = [];
  for (const [table, column, definition] of columns) {
    if (await addColumn(connection, table, column, definition)) {
      addedColumns.push(`${table}.${column}`);
    }
  }

  console.log(JSON.stringify({ migrated: true, addedColumns }, null, 2));
  await connection.end();
}

main().catch((error) => {
  console.error(
    JSON.stringify(
      {
        migrated: false,
        code: error.code,
        message: error.message,
        sqlMessage: error.sqlMessage,
      },
      null,
      2,
    ),
  );
  process.exit(1);
});
