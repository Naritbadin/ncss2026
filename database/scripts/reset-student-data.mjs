import fs from "node:fs";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const execute = process.argv.includes("--execute");

function sslConfig(url) {
  const sslMode = url.searchParams.get("ssl-mode");
  url.searchParams.delete("ssl-mode");
  const certPath = process.env.DATABASE_CA_CERT_PATH?.trim();
  const ca = certPath
    ? fs.readFileSync(certPath, "utf8").trim()
    : (process.env.DATABASE_CA_CERT || "").replace(/\\n/g, "\n").trim();
  return sslMode?.toUpperCase() === "REQUIRED"
    ? { ca, minVersion: "TLSv1.2", rejectUnauthorized: true }
    : undefined;
}

async function tableExists(connection, tableName) {
  const [rows] = await connection.query(
    `SELECT 1
     FROM information_schema.tables
     WHERE table_schema = DATABASE()
      AND table_name = ?
     LIMIT 1`,
    [tableName],
  );

  return rows.length > 0;
}

async function countTable(connection, tableName) {
  if (!(await tableExists(connection, tableName))) return null;
  const [rows] = await connection.query(`SELECT COUNT(*) AS count FROM \`${tableName}\``);
  return Number(rows[0]?.count ?? 0);
}

async function deleteTable(connection, tableName) {
  if (!(await tableExists(connection, tableName))) return { deleted: null, table: tableName };
  const [result] = await connection.query(`DELETE FROM \`${tableName}\``);
  return { deleted: Number(result.affectedRows ?? 0), table: tableName };
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required");

  const url = new URL(databaseUrl);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({
    multipleStatements: true,
    namedPlaceholders: true,
    ssl,
    uri: url.toString(),
  });

  const tables = [
    "audit_logs",
    "sdq_answers",
    "sdq_assessments",
    "student_accounts",
    "home_visit_records",
    "student_support_cases",
    "student_status_history",
    "student_health_records",
    "student_parent_mappings",
    "student_emergency_contacts",
    "student_documents",
    "student_addresses",
    "student_attendance",
    "student_attendance_records",
    "student_attendance_sessions",
    "student_enrollment_history",
    "student_enrollments",
    "parents",
    "students",
  ];

  const before = {};
  for (const table of tables) {
    before[table] = await countTable(connection, table);
  }

  if (!execute) {
    console.log(JSON.stringify({
      dryRun: true,
      executeCommand: "node database/scripts/reset-student-data.mjs --execute",
      willKeep: ["users", "teachers", "staff_departments", "staff_positions", "classrooms", "academic_years", "terms"],
      willReset: before,
    }, null, 2));
    await connection.end();
    return;
  }

  const deleted = [];
  try {
    await connection.beginTransaction();

    if (await tableExists(connection, "audit_logs")) {
      const [result] = await connection.query(
        `DELETE FROM audit_logs
         WHERE actor_student_account_id IS NOT NULL
          OR entity_table IN (
            'students',
            'student_accounts',
            'student_addresses',
            'student_attendance',
            'student_attendance_records',
            'student_attendance_sessions',
            'student_documents',
            'student_emergency_contacts',
            'student_enrollments',
            'student_health_records',
            'student_parent_mappings',
            'student_status_history',
            'student_support_cases',
            'home_visit_records',
            'sdq_assessments',
            'sdq_answers',
            'parents'
          )`,
      );
      deleted.push({ deleted: Number(result.affectedRows ?? 0), table: "audit_logs" });
    }

    for (const table of tables.filter((table) => table !== "audit_logs")) {
      deleted.push(await deleteTable(connection, table));
    }

    if (await tableExists(connection, "audit_logs")) {
      await connection.query(
        `INSERT INTO audit_logs(action, entity_table, new_values, reason)
         VALUES('reset_student_data', 'students', CAST(? AS JSON), 'reset all student-domain data before re-import')`,
        [JSON.stringify({ before, deleted })],
      );
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }

  console.log(JSON.stringify({
    dryRun: false,
    deleted,
    kept: ["users", "teachers", "staff_departments", "staff_positions", "classrooms", "academic_years", "terms"],
  }, null, 2));
}

main().catch((error) => {
  console.error(JSON.stringify({
    reset: false,
    code: error.code,
    message: error.message,
    sqlMessage: error.sqlMessage,
  }, null, 2));
  process.exit(1);
});
