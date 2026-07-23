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
  if (sslMode?.toUpperCase() !== "REQUIRED") return undefined;
  if (!ca) throw new Error("AIVEN_CA_CERT or AIVEN_CA_CERT_PATH is required when ssl-mode=REQUIRED");
  return { ca, minVersion: "TLSv1.2", rejectUnauthorized: true };
}

async function columnExists(connection, table, column) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS count
     FROM information_schema.columns
     WHERE table_schema=DATABASE() AND table_name=? AND column_name=?`,
    [table, column],
  );
  return Number(rows[0].count) > 0;
}

async function indexExists(connection, table, index) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS count
     FROM information_schema.statistics
     WHERE table_schema=DATABASE() AND table_name=? AND index_name=?`,
    [table, index],
  );
  return Number(rows[0].count) > 0;
}

async function constraintExists(connection, table, constraint) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS count
     FROM information_schema.table_constraints
     WHERE constraint_schema=DATABASE()
       AND table_name=?
       AND constraint_name=?
       AND constraint_type='FOREIGN KEY'`,
    [table, constraint],
  );
  return Number(rows[0].count) > 0;
}

async function applySoftDeletePolicy(connection, table, index, constraint) {
  const changes = [];
  const columns = [
    ["deleted_at", "DATETIME NULL"],
    ["deleted_by_user_id", "BIGINT NULL"],
    ["delete_reason", "VARCHAR(255) COLLATE utf8mb4_unicode_ci NULL"],
  ];

  for (const [column, definition] of columns) {
    if (!(await columnExists(connection, table, column))) {
      await connection.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
      changes.push(`${table}.${column}`);
    }
  }

  if (!(await indexExists(connection, table, index))) {
    await connection.query(
      `ALTER TABLE ${table} ADD KEY ${index} (deleted_at,academic_year_id)`,
    );
    changes.push(`${table}.${index}`);
  }

  if (!(await constraintExists(connection, table, constraint))) {
    await connection.query(
      `ALTER TABLE ${table}
       ADD CONSTRAINT ${constraint}
       FOREIGN KEY (deleted_by_user_id) REFERENCES users(id)`,
    );
    changes.push(`${table}.${constraint}`);
  }

  return changes;
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const url = new URL(process.env.DATABASE_URL);
  const connection = await mysql.createConnection({
    ssl: sslConfig(url),
    uri: url.toString(),
  });

  try {
    await connection.query("SET time_zone = '+07:00'");

    const policies = [
      ["student_health_records", "idx_student_health_deleted_year", "fk_student_health_deleted_by"],
      ["home_visit_records", "idx_home_visit_deleted_year", "fk_home_visit_deleted_by"],
      ["student_support_cases", "idx_student_support_deleted_year", "fk_student_support_deleted_by"],
    ];
    const changes = [];

    for (const policy of policies) {
      changes.push(...await applySoftDeletePolicy(connection, ...policy));
    }

    console.log(
      JSON.stringify({ migrated: true, policy: "student_care_admin", changes }, null, 2),
    );
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }, null, 2));
  process.exit(1);
});
