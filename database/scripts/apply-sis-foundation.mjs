import fs from "node:fs";
import mysql from "mysql2/promise";

function sslConfig(url) {
  const sslMode = url.searchParams.get("ssl-mode");
  url.searchParams.delete("ssl-mode");
  const certPath = process.env.AIVEN_CA_CERT_PATH?.trim();
  const ca = certPath
    ? fs.readFileSync(certPath, "utf8").trim()
    : (process.env.AIVEN_CA_CERT || "").replace(/\\n/g, "\n").trim();

  return sslMode && sslMode.toUpperCase() === "REQUIRED"
    ? { ca, minVersion: "TLSv1.2", rejectUnauthorized: true }
    : undefined;
}

async function columnExists(connection, tableName, columnName) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS count
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
      AND table_name = ?
      AND column_name = ?`,
    [tableName, columnName],
  );

  return Number(rows[0].count) > 0;
}

async function addColumnIfMissing(connection, tableName, columnName, definition) {
  if (await columnExists(connection, tableName, columnName)) {
    return false;
  }

  await connection.query(
    `ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`,
  );
  return true;
}

async function main() {
  const migrationSql = fs.readFileSync(
    "database/migrations/001_sis_foundation.sql",
    "utf8",
  );
  const databaseUrl = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(databaseUrl);
  const connection = await mysql.createConnection({
    uri: databaseUrl.toString(),
    multipleStatements: true,
    ssl,
  });

  await connection.query(migrationSql);

  const addedColumns = [];
  const columns = [
    ["users", "updated_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"],
    ["users", "deleted_at", "TIMESTAMP NULL"],
    ["students", "prefix_en", "VARCHAR(20) NULL"],
    ["students", "firstname_en", "VARCHAR(100) NULL"],
    ["students", "lastname_en", "VARCHAR(100) NULL"],
    ["students", "gender", "ENUM('M', 'F') NULL"],
    ["students", "birth_date", "DATE NULL"],
    ["students", "blood_type", "VARCHAR(5) NULL"],
    ["students", "religion_id", "INT NULL"],
    ["students", "nationality_id", "INT NULL"],
    ["students", "ethnicity_id", "INT NULL"],
    ["students", "disability_id", "INT NULL"],
    ["students", "orphan_status", "TINYINT DEFAULT 0"],
    ["students", "sibling_count", "TINYINT NULL"],
    ["students", "sibling_order", "TINYINT NULL"],
    ["students", "updated_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"],
    ["students", "deleted_at", "TIMESTAMP NULL"],
  ];

  for (const [tableName, columnName, definition] of columns) {
    const added = await addColumnIfMissing(
      connection,
      tableName,
      columnName,
      definition,
    );

    if (added) {
      addedColumns.push(`${tableName}.${columnName}`);
    }
  }

  const [tables] = await connection.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = DATABASE()
      AND table_name IN (
        'academic_years',
        'terms',
        'teachers',
        'classrooms',
        'student_enrollments',
        'student_attendance_sessions',
        'student_attendance_records',
        'audit_logs'
      )
     ORDER BY table_name`,
  );
  const [counts] = await connection.query(`
    SELECT 'users' AS table_name, COUNT(*) AS row_count FROM users
    UNION ALL SELECT 'students', COUNT(*) FROM students
    UNION ALL SELECT 'student_enrollments', COUNT(*) FROM student_enrollments
    UNION ALL SELECT 'classrooms', COUNT(*) FROM classrooms
  `);

  console.log(
    JSON.stringify(
      {
        migrated: true,
        tables: tables.map((row) => row.TABLE_NAME || row.table_name),
        addedColumns,
        counts,
      },
      null,
      2,
    ),
  );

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
