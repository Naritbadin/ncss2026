import fs from "node:fs";

import mysql from "mysql2/promise";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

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

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const url = new URL(process.env.DATABASE_URL);
  const connection = await mysql.createConnection({
    multipleStatements: true,
    ssl: sslConfig(url),
    uri: url.toString(),
  });
  try {
    const [[column]] = await connection.query(
      `SELECT column_type
       FROM information_schema.columns
       WHERE table_schema=DATABASE()
         AND table_name='student_enrollments' AND column_name='status'
       LIMIT 1`,
    );
    if (!column) throw new Error("STUDENT_ENROLLMENTS_STATUS_NOT_FOUND");
    const columnType = String(column.COLUMN_TYPE ?? column.column_type);
    if (!columnType.includes("พักการเรียน")) {
      await connection.query(
        fs.readFileSync(new URL("../migrations/032_student_enrollment_suspension.sql", import.meta.url), "utf8"),
      );
    }
    console.log(JSON.stringify({ migrated: true, policy: "student_enrollment_suspension" }));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }));
  process.exit(1);
});
