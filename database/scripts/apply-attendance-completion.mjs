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
  if (!(await columnExists(connection, table, column))) {
    await connection.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function main() {
  const url = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({
    uri: url.toString(),
    ssl,
    multipleStatements: true,
  });

  await connection.query(
    `ALTER TABLE users MODIFY role ENUM('admin','teacher','executive') NOT NULL DEFAULT 'teacher'`,
  );
  await addColumn(connection, "student_attendance_sessions", "locked_at", "DATETIME NULL");
  await addColumn(connection, "student_attendance_sessions", "last_edited_by_user_id", "BIGINT NULL");
  await addColumn(connection, "teacher_attendance", "verified_at", "DATETIME NULL");
  await addColumn(connection, "teacher_attendance", "admin_note", "VARCHAR(255) NULL");

  const sql = fs.readFileSync(
    "database/migrations/003_attendance_completion.sql",
    "utf8",
  );
  await connection.query(sql);

  const [users] = await connection.query(`SELECT role, COUNT(*) AS count FROM users GROUP BY role`);
  console.log(JSON.stringify({ migrated: true, users }));
  await connection.end();
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }));
  process.exit(1);
});
