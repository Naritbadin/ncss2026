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
  if (await columnExists(connection, table, column)) return false;
  await connection.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  return true;
}

async function main() {
  const url = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({ uri: url.toString(), ssl });

  const columns = [
    ["teachers", "nickname", "VARCHAR(80) NULL"],
    ["teachers", "birth_date", "DATE NULL"],
    ["teachers", "gender", "ENUM('M','F','X') NULL"],
    ["teachers", "nationality_id", "INT NULL"],
    ["teachers", "ethnicity_id", "INT NULL"],
    ["teachers", "religion_id", "INT NULL"],
    ["teachers", "blood_type", "VARCHAR(5) NULL"],
    ["teachers", "position_number", "VARCHAR(50) NULL"],
    ["teachers", "personnel_type", "VARCHAR(80) NULL"],
    ["teachers", "academic_standing", "VARCHAR(120) NULL"],
    ["teachers", "appointed_date", "DATE NULL"],
    ["teachers", "school_start_date", "DATE NULL"],
    ["teachers", "current_position_appointed_date", "DATE NULL"],
    ["teachers", "salary", "DECIMAL(10,2) NULL"],
    ["teachers", "teacher_license_expires_on", "DATE NULL"],
    ["teachers", "education_level", "VARCHAR(120) NULL"],
    ["teachers", "highest_qualification", "VARCHAR(150) NULL"],
    ["teachers", "major", "VARCHAR(150) NULL"],
    ["teachers", "minor", "VARCHAR(150) NULL"],
    ["teachers", "institution_name", "VARCHAR(200) NULL"],
    ["teachers", "education_graduation_date", "DATE NULL"],
    ["teachers", "current_address", "TEXT NULL"],
    ["teachers", "house_no", "VARCHAR(50) NULL"],
    ["teachers", "facebook_account", "VARCHAR(150) NULL"],
    ["teachers", "marital_status", "VARCHAR(80) NULL"],
    ["teachers", "spouse_name", "VARCHAR(150) NULL"],
    ["teachers", "spouse_occupation", "VARCHAR(150) NULL"],
    ["teachers", "child_count", "TINYINT UNSIGNED NULL"],
    ["teachers", "father_name", "VARCHAR(150) NULL"],
    ["teachers", "mother_name", "VARCHAR(150) NULL"],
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
  console.error(JSON.stringify({
    migrated: false,
    code: error.code,
    message: error.message,
    sqlMessage: error.sqlMessage,
  }, null, 2));
  process.exit(1);
});
