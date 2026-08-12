import fs from "node:fs";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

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

async function columnExists(connection, table, column) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS count
     FROM information_schema.columns
     WHERE table_schema=DATABASE() AND table_name=? AND column_name=?`,
    [table, column],
  );
  return Number(rows[0].count) > 0;
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const url = new URL(process.env.DATABASE_URL);
  const connection = await mysql.createConnection({ ssl: sslConfig(url), uri: url.toString() });

  try {
    await connection.query("SET time_zone = '+07:00'");
    const changes = [];
    if (!(await columnExists(connection, "students", "disadvantage_status"))) {
      await connection.query(
        `ALTER TABLE students
         ADD COLUMN disadvantage_status VARCHAR(255) COLLATE utf8mb4_unicode_ci NULL
         AFTER parents_marital_status`,
      );
      changes.push("students.disadvantage_status");
    }
    if (!(await columnExists(connection, "student_parent_mappings", "relationship_detail"))) {
      await connection.query(
        `ALTER TABLE student_parent_mappings
         ADD COLUMN relationship_detail VARCHAR(80) COLLATE utf8mb4_unicode_ci NULL
         AFTER relationship_code`,
      );
      changes.push("student_parent_mappings.relationship_detail");
    }
    console.log(JSON.stringify({ migrated: true, policy: "dmc_student_enrichment", changes }, null, 2));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }, null, 2));
  process.exit(1);
});
