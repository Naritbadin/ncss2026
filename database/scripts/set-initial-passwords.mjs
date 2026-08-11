import mysql from "mysql2/promise";
import { scryptSync, randomBytes } from "node:crypto";
import fs from "node:fs";

const DEFAULT_PASSWORD = process.env.INITIAL_PASSWORD || "ncss2026";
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

  return sslMode && sslMode.toUpperCase() === "REQUIRED"
    ? { ca, minVersion: "TLSv1.2", rejectUnauthorized: true }
    : undefined;
}

async function main() {
  const databaseUrl = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(databaseUrl);
  const connection = await mysql.createConnection({
    uri: databaseUrl.toString(),
    ssl,
  });
  const passwordHash = hashPassword(DEFAULT_PASSWORD);

  await connection.execute(
    `UPDATE users
     SET password_hash = ?
     WHERE username REGEXP '^t[0-9]{3}$'`,
    [passwordHash],
  );

  const [rows] = await connection.query(
    `SELECT COUNT(*) AS updated_count
     FROM users
     WHERE username REGEXP '^t[0-9]{3}$'
      AND password_hash LIKE 'scrypt$%'`,
  );

  console.log(
    JSON.stringify(
      {
        updated: rows[0].updated_count,
        usernamePattern: "t001-t027",
        initialPassword: DEFAULT_PASSWORD,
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
        updated: false,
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
