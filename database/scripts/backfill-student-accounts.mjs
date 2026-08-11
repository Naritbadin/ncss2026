import { randomBytes, scryptSync } from "node:crypto";
import fs from "node:fs";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const KEY_LENGTH = 64;

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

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

function defaultPasswordFromBirthDate(value) {
  if (!value) return null;

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const buddhistYear = date.getFullYear() + 543;

  return `${day}/${month}/${buddhistYear}`;
}

async function main() {
  const url = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({ uri: url.toString(), ssl });

  const [students] = await connection.query(
    `SELECT id, student_code, birth_date
     FROM students
     WHERE deleted_at IS NULL
      AND student_code IS NOT NULL
      AND student_code <> ''
      AND birth_date IS NOT NULL
      AND (
        current_status_code = 'studying'
        OR current_status_code IS NULL
      )
     ORDER BY student_code`,
  );

  let created = 0;
  let resetDefaultPasswords = 0;
  let skippedWithoutPassword = 0;

  for (const student of students) {
    const password = defaultPasswordFromBirthDate(student.birth_date);

    if (!password) {
      skippedWithoutPassword += 1;
      continue;
    }

    const [result] = await connection.execute(
      `INSERT INTO student_accounts
        (student_id, username, password_hash, force_password_change)
       VALUES (?, ?, ?, TRUE)
       ON DUPLICATE KEY UPDATE
        username = VALUES(username),
        password_hash = IF(force_password_change = TRUE, VALUES(password_hash), password_hash)`,
      [student.id, String(student.student_code).trim(), hashPassword(password)],
    );
    if (result.affectedRows === 1) {
      created += 1;
    } else {
      resetDefaultPasswords += 1;
    }
  }

  const [totalRows] = await connection.query(
    `SELECT COUNT(*) AS count FROM student_accounts`,
  );

  console.log(JSON.stringify({
    created,
    resetDefaultPasswords,
    skippedWithoutPassword,
    totalStudentAccounts: Number(totalRows[0].count),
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
