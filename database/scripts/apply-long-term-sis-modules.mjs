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

async function main() {
  const url = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({
    uri: url.toString(),
    multipleStatements: true,
    ssl,
  });

  const sql = fs.readFileSync("database/migrations/007_long_term_sis_modules.sql", "utf8");
  await connection.query(sql);

  const [counts] = await connection.query(`
    SELECT 'student_status_history' table_name, COUNT(*) row_count FROM student_status_history
    UNION ALL SELECT 'staff_employment_history', COUNT(*) FROM staff_employment_history
    UNION ALL SELECT 'student_documents', COUNT(*) FROM student_documents
    UNION ALL SELECT 'staff_documents', COUNT(*) FROM staff_documents
    UNION ALL SELECT 'home_visit_records', COUNT(*) FROM home_visit_records
    UNION ALL SELECT 'student_support_cases', COUNT(*) FROM student_support_cases
  `);

  console.log(JSON.stringify({ migrated: true, counts }, null, 2));
  await connection.end();
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, message: error.message }, null, 2));
  process.exit(1);
});
