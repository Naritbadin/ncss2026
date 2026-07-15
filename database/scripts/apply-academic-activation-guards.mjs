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
    `SELECT COUNT(*) count
     FROM information_schema.columns
     WHERE table_schema=DATABASE() AND table_name=? AND column_name=?`,
    [table, column],
  );
  return Number(rows[0].count) > 0;
}

async function indexExists(connection, table, index) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) count
     FROM information_schema.statistics
     WHERE table_schema=DATABASE() AND table_name=? AND index_name=?`,
    [table, index],
  );
  return Number(rows[0].count) > 0;
}

async function addGuard(connection, table, indexName) {
  if (!(await columnExists(connection, table, "active_singleton"))) {
    await connection.query(
      `ALTER TABLE ${table}
       ADD COLUMN active_singleton TINYINT
       GENERATED ALWAYS AS (CASE WHEN is_active=1 THEN 1 ELSE NULL END) STORED`,
    );
  }
  if (!(await indexExists(connection, table, indexName))) {
    await connection.query(`ALTER TABLE ${table} ADD UNIQUE INDEX ${indexName} (active_singleton)`);
  }
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const url = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({ uri: url.toString(), ssl });

  try {
    await connection.query("SET time_zone = '+07:00'");

    const [activeYears] = await connection.query(
      `SELECT id FROM academic_years WHERE is_active=TRUE ORDER BY starts_on DESC,id DESC`,
    );
    const activeYearId = activeYears[0] ? Number(activeYears[0].id) : null;
    if (activeYears.length > 1) {
      await connection.query(
        `UPDATE academic_years SET is_active=FALSE WHERE is_active=TRUE AND id<>?`,
        [activeYearId],
      );
    }

    const [activeTerms] = activeYearId
      ? await connection.query(
          `SELECT id FROM terms
           WHERE is_active=TRUE AND academic_year_id=?
           ORDER BY term_no DESC,id DESC`,
          [activeYearId],
        )
      : [[]];
    const activeTermId = activeTerms[0] ? Number(activeTerms[0].id) : null;
    await connection.query(
      activeTermId
        ? `UPDATE terms SET is_active=(id=?) WHERE is_active=TRUE OR id=?`
        : `UPDATE terms SET is_active=FALSE WHERE is_active=TRUE`,
      activeTermId ? [activeTermId, activeTermId] : [],
    );

    await addGuard(connection, "academic_years", "uq_academic_years_single_active");
    await addGuard(connection, "terms", "uq_terms_single_active");

    console.log(JSON.stringify({ migrated: true, activeYearId, activeTermId }, null, 2));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }, null, 2));
  process.exit(1);
});
