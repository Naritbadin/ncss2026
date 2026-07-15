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

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const url = new URL(process.env.DATABASE_URL);
  const connection = await mysql.createConnection({ uri: url.toString(), ssl: sslConfig(url) });

  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS login_rate_limits (
        identifier_hash CHAR(64) NOT NULL,
        failure_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
        window_started_at DATETIME NOT NULL,
        last_failed_at DATETIME NOT NULL,
        expires_at DATETIME NOT NULL,
        PRIMARY KEY (identifier_hash),
        INDEX idx_login_rate_limits_expires (expires_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const [legacyTables] = await connection.query(
      `SELECT COUNT(*) count FROM information_schema.tables
       WHERE table_schema=DATABASE() AND table_name='login_attempts'`,
    );
    if (Number(legacyTables[0]?.count ?? 0) > 0) {
      await connection.query(`
        INSERT INTO login_rate_limits
          (identifier_hash,failure_count,window_started_at,last_failed_at,expires_at)
        SELECT identifier_hash,LEAST(COUNT(*),65535),MIN(attempted_at),MAX(attempted_at),
               DATE_ADD(MIN(attempted_at),INTERVAL 15 MINUTE)
        FROM login_attempts
        WHERE attempted_at >= DATE_SUB(NOW(),INTERVAL 15 MINUTE)
        GROUP BY identifier_hash
        ON DUPLICATE KEY UPDATE
          failure_count=GREATEST(failure_count,VALUES(failure_count)),
          window_started_at=LEAST(window_started_at,VALUES(window_started_at)),
          last_failed_at=GREATEST(last_failed_at,VALUES(last_failed_at)),
          expires_at=GREATEST(expires_at,VALUES(expires_at))
      `);
    }

    console.log(JSON.stringify({ migrated: true, table: "login_rate_limits" }, null, 2));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }, null, 2));
  process.exit(1);
});
