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
  const source = new URL("../migrations/030_advisor_integrity.sql", import.meta.url);
  const connection = await mysql.createConnection({
    multipleStatements: true,
    ssl: sslConfig(url),
    uri: url.toString(),
  });

  try {
    const [anomalies] = await connection.query(
      `SELECT COUNT(*) count
       FROM (
         SELECT classroom_id
         FROM classroom_advisors
         GROUP BY classroom_id
         HAVING SUM(CASE WHEN is_primary=1 THEN 1 ELSE 0 END)<>1
           OR SUM(CASE WHEN is_primary IS NULL OR is_primary NOT IN (0,1) THEN 1 ELSE 0 END)>0
       ) invalid_rooms`,
    );
    if (Number(anomalies[0]?.count) > 0) {
      throw new Error(`ADVISOR_PRIMARY_REVIEW_REQUIRED: ${anomalies[0].count} classrooms; resolve in /admin/data-health before migration`);
    }
    await connection.query(fs.readFileSync(source, "utf8"));
    console.log(JSON.stringify({
      migrated: true,
      policy: "advisor_integrity",
    }, null, 2));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }, null, 2));
  process.exit(1);
});
