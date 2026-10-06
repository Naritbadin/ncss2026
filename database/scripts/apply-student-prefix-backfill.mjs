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

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const url = new URL(process.env.DATABASE_URL);
  const connection = await mysql.createConnection({ ssl: sslConfig(url), uri: url.toString() });

  try {
    await connection.beginTransaction();
    const [result] = await connection.query(
      `UPDATE students s
       INNER JOIN (
         SELECT name_th,MIN(id) prefix_id
         FROM ref_prefixes
         WHERE is_active=TRUE
           AND person_type IN ('student','all')
         GROUP BY name_th
         HAVING COUNT(*)=1
       ) matched_prefix ON matched_prefix.name_th=TRIM(s.prefix)
       SET s.prefix_id=matched_prefix.prefix_id
       WHERE s.deleted_at IS NULL
         AND s.prefix_id IS NULL`,
    );
    await connection.commit();
    console.log(JSON.stringify({
      migrated: true,
      policy: "student_prefix_backfill",
      updated: Number(result.affectedRows),
    }, null, 2));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }, null, 2));
  process.exit(1);
});
