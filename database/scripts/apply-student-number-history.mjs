import fs from "node:fs";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const url = new URL(process.env.DATABASE_URL);
  const connection = await mysql.createConnection({ uri: url.toString(), multipleStatements: true });
  try {
    await connection.query(fs.readFileSync(new URL("../migrations/035_student_number_history.sql", import.meta.url), "utf8"));
    console.log(JSON.stringify({ migrated: true, policy: "student_number_history" }));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ migrated: false, code: error.code, message: error.message }));
  process.exit(1);
});
