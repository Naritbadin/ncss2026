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

async function columnExists(connection, tableName, columnName) {
  const [rows] = await connection.query(
    `SELECT 1
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
      AND table_name = ?
      AND column_name = ?
     LIMIT 1`,
    [tableName, columnName],
  );

  return rows.length > 0;
}

async function indexExists(connection, tableName, indexName) {
  const [rows] = await connection.query(
    `SELECT 1
     FROM information_schema.statistics
     WHERE table_schema = DATABASE()
      AND table_name = ?
      AND index_name = ?
     LIMIT 1`,
    [tableName, indexName],
  );

  return rows.length > 0;
}

async function ensureStudentAuditActor(connection) {
  if (!(await columnExists(connection, "audit_logs", "actor_student_account_id"))) {
    await connection.query(
      `ALTER TABLE audit_logs
       ADD COLUMN actor_student_account_id BIGINT NULL AFTER actor_user_id`,
    );
  }

  if (!(await indexExists(connection, "audit_logs", "idx_audit_logs_student_actor"))) {
    await connection.query(
      `ALTER TABLE audit_logs
       ADD INDEX idx_audit_logs_student_actor (actor_student_account_id)`,
    );
  }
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
  await ensureStudentAuditActor(connection);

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
