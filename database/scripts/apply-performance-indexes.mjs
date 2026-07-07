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

async function tableExists(connection, table) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) count FROM information_schema.tables
     WHERE table_schema=DATABASE() AND table_name=?`,
    [table],
  );
  return Number(rows[0]?.count ?? 0) > 0;
}

async function columnExists(connection, table, column) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) count FROM information_schema.columns
     WHERE table_schema=DATABASE() AND table_name=? AND column_name=?`,
    [table, column],
  );
  return Number(rows[0]?.count ?? 0) > 0;
}

async function indexExists(connection, table, indexName) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) count FROM information_schema.statistics
     WHERE table_schema=DATABASE() AND table_name=? AND index_name=?`,
    [table, indexName],
  );
  return Number(rows[0]?.count ?? 0) > 0;
}

async function addIndex(connection, table, indexName, columns) {
  if (!(await tableExists(connection, table))) return { skipped: true, table, indexName, reason: "missing_table" };
  const requiredColumns = columns.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) ?? [];
  for (const column of requiredColumns) {
    if (["desc", "asc"].includes(column.toLowerCase())) continue;
    if (!(await columnExists(connection, table, column))) {
      return { skipped: true, table, indexName, reason: `missing_column:${column}` };
    }
  }
  if (await indexExists(connection, table, indexName)) {
    return { skipped: true, table, indexName, reason: "exists" };
  }
  await connection.query(`ALTER TABLE ${table} ADD INDEX ${indexName} ${columns}`);
  return { added: true, table, indexName };
}

async function main() {
  const url = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({ uri: url.toString(), ssl });

  const indexes = [
    ["academic_years", "idx_academic_years_active_year", "(is_active, buddhist_year)"],
    ["users", "idx_users_role_deleted_name", "(role, deleted_at, firstname, lastname)"],
    ["users", "idx_users_deleted_role_name", "(deleted_at, role, firstname, lastname)"],
    ["students", "idx_students_status_deleted_name", "(current_status_code, deleted_at, firstname, lastname)"],
    ["students", "idx_students_classroom_legacy", "(class_level, room, firstname, lastname)"],
    ["teachers", "idx_teachers_status_deleted_position", "(employment_status, deleted_at, position_id, primary_department_id)"],
    ["student_enrollments", "idx_student_enrollments_year_class_status", "(academic_year_id, classroom_id, status)"],
    ["student_enrollments", "idx_student_enrollments_student_year", "(student_id, academic_year_id)"],
    ["student_enrollments", "idx_student_enrollments_class_status_number", "(classroom_id, status, student_number, student_id)"],
    ["student_attendance_sessions", "idx_sas_date_classroom", "(attendance_date, classroom_id)"],
    ["student_attendance_sessions", "idx_sas_year_term_date", "(academic_year_id, term_id, attendance_date)"],
    ["student_attendance_records", "idx_sar_session_status", "(session_id, status)"],
    ["student_attendance_records", "idx_sar_student_status", "(student_id, status)"],
    ["teacher_attendance", "idx_teacher_attendance_date_verified", "(attendance_date, is_verified)"],
    ["teacher_attendance", "idx_teacher_attendance_date_status", "(attendance_date, status)"],
    ["school_calendar", "idx_school_calendar_type_date", "(day_type, calendar_date)"],
    ["school_calendar_events", "idx_school_calendar_events_type_date", "(event_type, event_date)"],
    ["audit_logs", "idx_audit_logs_created_at", "(created_at)"],
    ["audit_logs", "idx_audit_logs_action_created", "(action, created_at)"],
    ["sdq_rounds", "idx_sdq_rounds_starts_id", "(starts_on, id)"],
    ["sdq_assessments", "idx_sdq_assessments_status_submitted", "(status, submitted_at)"],
    ["sdq_assessments", "idx_sdq_assessments_status_round_student", "(status, round_id, student_id)"],
    ["sdq_assessments", "idx_sdq_assessments_round_student_status_role", "(round_id, student_id, status, evaluator_role)"],
  ];

  const results = [];
  for (const [table, indexName, columns] of indexes) {
    results.push(await addIndex(connection, table, indexName, columns));
  }

  console.log(JSON.stringify({ migrated: true, results }, null, 2));
  await connection.end();
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, message: error.message }, null, 2));
  process.exit(1);
});
