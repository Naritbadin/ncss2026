import fs from "node:fs";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";
nextEnv.loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const url = new URL(process.env.DATABASE_URL);
const requiredTls = url.searchParams.get("ssl-mode")?.toUpperCase() === "REQUIRED";
url.searchParams.delete("ssl-mode");
const ca = process.env.DATABASE_CA_CERT_PATH
  ? fs.readFileSync(process.env.DATABASE_CA_CERT_PATH, "utf8")
  : process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
if (requiredTls && !ca) throw new Error("Trusted DATABASE_CA_CERT is required");
const connection = await mysql.createConnection({ uri: url.toString(), multipleStatements: true, ssl: requiredTls ? { ca, rejectUnauthorized: true } : undefined });
try {
  let sql = fs.readFileSync(new URL("../migrations/027_operations_release_hardening.sql", import.meta.url), "utf8");
  const [columns] = await connection.query("SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='incoming_documents' AND column_name='urgency'");
  if (columns.length) sql = sql.replace(/ALTER TABLE incoming_documents[^;]+;/, "");
  await connection.query(sql);
  console.log(JSON.stringify({ migrated: true, policy: "operations_release_hardening" }));
} finally { await connection.end(); }
