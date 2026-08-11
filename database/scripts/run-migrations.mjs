import { spawn } from "node:child_process";
import fs from "node:fs";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

import { migrations, projectRoot } from "./migration-manifest.mjs";
import {
  isAllowedLegacyChecksum,
  migrationChecksum,
} from "./migration-checksum.mjs";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(projectRoot);

function sslConfig(url) {
  const sslMode = url.searchParams.get("ssl-mode");
  url.searchParams.delete("ssl-mode");
  const certPath = process.env.DATABASE_CA_CERT_PATH?.trim();
  const ca = certPath
    ? fs.readFileSync(certPath, "utf8").trim()
    : (process.env.DATABASE_CA_CERT || "").replace(/\\n/g, "\n").trim();

  if (sslMode?.toUpperCase() !== "REQUIRED") return undefined;
  if (!ca) throw new Error("DATABASE_CA_CERT or DATABASE_CA_CERT_PATH is required when ssl-mode=REQUIRED");
  return { ca, minVersion: "TLSv1.2", rejectUnauthorized: true };
}

function runMigration(runner) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [runner], {
      cwd: projectRoot,
      env: process.env,
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Migration runner failed with exit code ${code}`));
    });
  });
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const url = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({ uri: url.toString(), ssl });
  let lockAcquired = false;

  try {
    await connection.query("SET time_zone = '+07:00'");
    await connection.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version CHAR(3) PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        checksum CHAR(64) NOT NULL,
        execution_ms INT UNSIGNED NOT NULL,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    );

    const [lockRows] = await connection.query(
      `SELECT GET_LOCK('ncss2026_schema_migrations',60) acquired`,
    );
    lockAcquired = Number(lockRows[0]?.acquired) === 1;
    if (!lockAcquired) throw new Error("Could not acquire the database migration lock");

    const [appliedRows] = await connection.query(
      `SELECT version,name,checksum FROM schema_migrations ORDER BY version`,
    );
    const applied = new Map(appliedRows.map((row) => [String(row.version), row]));
    const completed = [];
    const skipped = [];

    for (const migration of migrations) {
      const expectedChecksum = migrationChecksum(migration);
      const existing = applied.get(migration.version);
      if (existing) {
        if (String(existing.checksum) !== expectedChecksum || String(existing.name) !== migration.name) {
          const existingChecksum = String(existing.checksum);
          if (
            String(existing.name) !== migration.name ||
            !isAllowedLegacyChecksum(migration.version, existingChecksum)
          ) {
            throw new Error(`Applied migration ${migration.version} does not match the repository manifest`);
          }

          const [repairResult] = await connection.query(
            `UPDATE schema_migrations
             SET checksum=?
             WHERE version=? AND name=? AND checksum=?`,
            [expectedChecksum, migration.version, migration.name, existingChecksum],
          );
          if (repairResult.affectedRows !== 1) {
            throw new Error(`Could not repair legacy checksum for migration ${migration.version}`);
          }
          console.log(`Repaired legacy checksum for migration ${migration.version}`);
        }
        skipped.push(migration.version);
        continue;
      }

      const startedAt = Date.now();
      console.log(`Applying ${migration.version}_${migration.name}`);
      await runMigration(migration.runner);
      const executionMs = Date.now() - startedAt;
      await connection.query(
        `INSERT INTO schema_migrations(version,name,checksum,execution_ms)
         VALUES(?,?,?,?)`,
        [migration.version, migration.name, expectedChecksum, executionMs],
      );
      completed.push(migration.version);
    }

    console.log(JSON.stringify({ migrated: true, completed, skipped }, null, 2));
  } finally {
    if (lockAcquired) {
      await connection.query(`SELECT RELEASE_LOCK('ncss2026_schema_migrations')`);
    }
    await connection.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }, null, 2));
  process.exit(1);
});
