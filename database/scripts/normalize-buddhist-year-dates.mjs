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

async function countBuddhistYearDates(connection, table, column) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS count FROM ${table}
     WHERE ${column} IS NOT NULL AND YEAR(${column}) BETWEEN 2400 AND 2999`,
  );
  return Number(rows[0].count);
}

async function main() {
  const url = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({
    uri: url.toString(),
    multipleStatements: true,
    ssl,
  });

  const targets = [
    ["students", "birth_date"],
    ["students", "admission_date"],
    ["students", "graduation_date"],
    ["teachers", "hire_date"],
    ["teachers", "retire_date"],
    ["student_enrollments", "enrolled_at"],
    ["student_enrollments", "exited_at"],
    ["student_status_history", "changed_on"],
    ["staff_employment_history", "effective_on"],
  ];
  const before = {};
  for (const [table, column] of targets) {
    before[`${table}.${column}`] = await countBuddhistYearDates(connection, table, column);
  }

  const sql = fs.readFileSync("database/migrations/009_normalize_buddhist_year_dates.sql", "utf8");
  await connection.query(sql);

  const after = {};
  for (const [table, column] of targets) {
    after[`${table}.${column}`] = await countBuddhistYearDates(connection, table, column);
  }

  console.log(JSON.stringify({ normalized: true, before, after }, null, 2));
  await connection.end();
}

main().catch((error) => {
  console.error(
    JSON.stringify(
      {
        normalized: false,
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
