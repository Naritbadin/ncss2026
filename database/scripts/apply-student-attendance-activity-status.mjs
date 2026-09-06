import fs from "node:fs";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const statusDefinition = `ENUM(
  'มาเรียน',
  'กิจกรรม',
  'ขออนุญาตเข้าสาย',
  'สาย',
  'ลาป่วย',
  'ลากิจ',
  'ขาด'
) COLLATE utf8mb4_unicode_ci DEFAULT 'มาเรียน'`;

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

async function hasActivityStatus(connection, table) {
  const [rows] = await connection.query(
    `SELECT column_type
     FROM information_schema.columns
     WHERE table_schema=DATABASE() AND table_name=? AND column_name='status'
     LIMIT 1`,
    [table],
  );
  return String(rows[0]?.COLUMN_TYPE ?? rows[0]?.column_type ?? "").includes("กิจกรรม");
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const url = new URL(process.env.DATABASE_URL);
  const connection = await mysql.createConnection({ ssl: sslConfig(url), uri: url.toString() });

  try {
    await connection.query("SET time_zone = '+07:00'");
    const changes = [];
    for (const table of ["student_attendance", "student_attendance_records"]) {
      if (!(await hasActivityStatus(connection, table))) {
        await connection.query(`ALTER TABLE ${table} MODIFY COLUMN status ${statusDefinition}`);
        changes.push(`${table}.status`);
      }
    }
    console.log(JSON.stringify({ migrated: true, policy: "student_attendance_activity_status", changes }, null, 2));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }, null, 2));
  process.exit(1);
});
