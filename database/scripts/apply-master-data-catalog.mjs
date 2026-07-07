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

async function indexExists(connection, table, indexName) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS count FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?`,
    [table, indexName],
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

async function addIndex(connection, table, indexName, definition) {
  if (await indexExists(connection, table, indexName)) {
    return false;
  }
  await connection.query(`ALTER TABLE ${table} ADD INDEX ${indexName} ${definition}`);
  return true;
}

async function main() {
  const url = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({
    uri: url.toString(),
    multipleStatements: true,
    ssl,
  });

  const sql = fs.readFileSync(
    "database/migrations/005_master_data_catalog.sql",
    "utf8",
  );
  await connection.query(sql);

  const addedColumns = [];
  const addedIndexes = [];
  const columns = [
    ["students", "prefix_id", "INT NULL"],
    ["students", "current_status_code", "VARCHAR(40) NULL"],
    ["students", "admission_date", "DATE NULL"],
    ["students", "admission_academic_year_id", "BIGINT NULL"],
    ["students", "previous_school_name", "VARCHAR(200) NULL"],
    ["students", "graduation_date", "DATE NULL"],
    ["students", "exit_reason", "VARCHAR(255) NULL"],
    ["students", "primary_phone_number", "VARCHAR(20) NULL"],
    ["students", "line_id", "VARCHAR(80) NULL"],
    ["teachers", "prefix_id", "INT NULL"],
    ["teachers", "position_id", "BIGINT NULL"],
    ["teachers", "primary_department_id", "BIGINT NULL"],
    ["teachers", "employment_type", "ENUM('civil_servant','government_employee','permanent_employee','temporary_employee','contractor','other') NULL"],
    ["teachers", "hire_date", "DATE NULL"],
    ["teachers", "retire_date", "DATE NULL"],
    ["teachers", "teacher_license_no", "VARCHAR(50) NULL"],
    ["teachers", "email", "VARCHAR(120) NULL"],
    ["teachers", "line_id", "VARCHAR(80) NULL"],
    ["parents", "email", "VARCHAR(120) NULL"],
    ["parents", "line_id", "VARCHAR(80) NULL"],
    ["parents", "address_text", "VARCHAR(255) NULL"],
    ["student_parent_mappings", "relationship_code", "VARCHAR(40) NULL"],
  ];

  for (const [table, column, definition] of columns) {
    if (await addColumn(connection, table, column, definition)) {
      addedColumns.push(`${table}.${column}`);
    }
  }

  const indexes = [
    ["students", "idx_students_prefix_id", "(prefix_id)"],
    ["students", "idx_students_current_status_code", "(current_status_code)"],
    ["students", "idx_students_admission_year", "(admission_academic_year_id)"],
    ["teachers", "idx_teachers_prefix_id", "(prefix_id)"],
    ["teachers", "idx_teachers_position_id", "(position_id)"],
    ["teachers", "idx_teachers_primary_department_id", "(primary_department_id)"],
    ["student_parent_mappings", "idx_student_parent_relationship_code", "(relationship_code)"],
  ];

  for (const [table, indexName, definition] of indexes) {
    if (await addIndex(connection, table, indexName, definition)) {
      addedIndexes.push(`${table}.${indexName}`);
    }
  }

  await connection.query(
    `UPDATE students
     SET current_status_code = CASE status
       WHEN 'กำลังศึกษา' THEN 'studying'
       WHEN 'จบการศึกษา' THEN 'graduated'
       WHEN 'สำเร็จการศึกษา' THEN 'graduated'
       WHEN 'จำหน่าย' THEN 'transferred'
       ELSE current_status_code
     END
     WHERE current_status_code IS NULL`,
  );

  const [counts] = await connection.query(`
    SELECT 'ref_prefixes' AS table_name, COUNT(*) AS row_count FROM ref_prefixes
    UNION ALL SELECT 'staff_departments', COUNT(*) FROM staff_departments
    UNION ALL SELECT 'staff_positions', COUNT(*) FROM staff_positions
    UNION ALL SELECT 'student_emergency_contacts', COUNT(*) FROM student_emergency_contacts
  `);

  console.log(JSON.stringify({ migrated: true, addedColumns, addedIndexes, counts }, null, 2));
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
