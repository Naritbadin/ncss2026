import fs from "node:fs";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

function sslConfig(url) {
  const sslMode = url.searchParams.get("ssl-mode");
  url.searchParams.delete("ssl-mode");
  const ca = (process.env.AIVEN_CA_CERT || "").replace(/\\n/g, "\n").trim();
  return sslMode?.toUpperCase() === "REQUIRED"
    ? { ca, minVersion: "TLSv1.2", rejectUnauthorized: true }
    : undefined;
}

async function main() {
  const sql = fs.readFileSync("database/migrations/011_sdq_module.sql", "utf8");
  const url = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({
    uri: url.toString(),
    multipleStatements: true,
    ssl,
  });

  await connection.query(sql);

  const [tables] = await connection.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = DATABASE()
      AND table_name IN ('student_accounts','sdq_rounds','sdq_questions','sdq_assessments','sdq_answers')
     ORDER BY table_name`,
  );
  const [questionRows] = await connection.query(
    `SELECT COUNT(*) AS count FROM sdq_questions WHERE is_active = TRUE`,
  );

  console.log(JSON.stringify({
    migrated: true,
    tables: tables.map((row) => row.TABLE_NAME || row.table_name),
    activeQuestions: Number(questionRows[0].count),
  }, null, 2));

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
