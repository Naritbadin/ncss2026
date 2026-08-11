import { spawn } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

import { projectRoot } from "./migration-manifest.mjs";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(projectRoot);

export function assertCleanTestDatabaseUrl(value) {
  if (!value?.trim()) throw new Error("DATABASE_URL is required");
  const url = new URL(value);
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!databaseName.toLowerCase().endsWith("_test")) {
    throw new Error("Clean bootstrap refuses databases whose name does not end with _test");
  }
  return { url, databaseName };
}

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

function runMigrations() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["database/scripts/run-migrations.mjs"], {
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

export async function bootstrapCleanTestDatabase(databaseUrl = process.env.DATABASE_URL) {
  const { url, databaseName } = assertCleanTestDatabaseUrl(databaseUrl);
  const ssl = sslConfig(url);
  const connection = await mysql.createConnection({
    uri: url.toString(),
    multipleStatements: true,
    ssl,
  });

  try {
    const [tables] = await connection.query(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = ? AND table_type = 'BASE TABLE'`,
      [databaseName],
    );
    if (tables.length > 0) {
      throw new Error("Clean bootstrap refuses to run unless the _test database has no tables");
    }

    const baseline = fs.readFileSync(
      new URL("../baseline/legacy-test-baseline.sql", import.meta.url),
      "utf8",
    );
    await connection.query(baseline);
  } finally {
    await connection.end();
  }

  await runMigrations();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  bootstrapCleanTestDatabase().catch((error) => {
    console.error(JSON.stringify({ bootstrapped: false, message: error.message }, null, 2));
    process.exit(1);
  });
}
