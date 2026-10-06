import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";

import mysql from "mysql2/promise";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const integrationUrl = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(
  ["127.0.0.1", "localhost"].includes(integrationUrl.hostname)
    && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(integrationUrl.pathname),
  "INTEGRATION_TEST_DATABASE_REQUIRED",
);
integrationUrl.searchParams.delete("ssl-mode");

function runBackfill(databaseUrl) {
  return new Promise((resolve, reject) => {
    let output = "";
    const child = spawn(
      process.execPath,
      ["database/scripts/apply-staff-prefix-backfill.mjs"],
      {
        cwd: process.cwd(),
        env: { ...process.env, DATABASE_URL: databaseUrl },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    child.stdout.on("data", (chunk) => {
      output += chunk;
    });
    child.stderr.on("data", (chunk) => {
      output += chunk;
    });
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) resolve(output);
      else reject(new Error(output || `Backfill exited with code ${code}`));
    });
  });
}

const db = await mysql.createConnection(integrationUrl.toString());
let userId = null;

try {
  const suffix = randomBytes(6).toString("hex");
  const [userResult] = await db.execute(
    `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
     VALUES(?,?,'นาย','ทดสอบ Backfill','คำนำหน้า','teacher')`,
    [`qa_prefix_${suffix}`, `disabled-${randomBytes(24).toString("hex")}`],
  );
  userId = Number(userResult.insertId);
  await db.execute(
    `INSERT INTO teachers(
       user_id,employee_code,prefix,firstname,lastname,position_name,
       prefix_id,position_id,primary_department_id,employment_status
     )
     VALUES(?,?,'นาย','ทดสอบ Backfill','คำนำหน้า','ม.9/9',NULL,NULL,NULL,'ปฏิบัติงาน')`,
    [userId, `QAP${suffix}`],
  );

  const firstRun = await runBackfill(integrationUrl.toString());
  const [[teacher]] = await db.execute(
    `SELECT t.prefix_id,t.position_id,t.primary_department_id,rp.name_th prefix_name
     FROM teachers t
     LEFT JOIN ref_prefixes rp ON rp.id=t.prefix_id
     WHERE t.user_id=?`,
    [userId],
  );
  assert.equal(teacher.prefix_name, "นาย");
  assert.equal(teacher.position_id, null);
  assert.equal(teacher.primary_department_id, null);

  const secondRun = await runBackfill(integrationUrl.toString());
  assert.match(secondRun, /"updated": 0/);
  console.log(JSON.stringify({
    exactPrefixLinked: "passed",
    firstRunReported: /"migrated": true/.test(firstRun),
    idempotent: "passed",
    unrelatedFieldsUntouched: "passed",
  }));
} finally {
  if (userId) {
    await db.execute("DELETE FROM teachers WHERE user_id=?", [userId]);
    await db.execute("DELETE FROM users WHERE id=?", [userId]);
  }
  await db.end();
}
