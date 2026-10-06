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
    const child = spawn(process.execPath, ["database/scripts/apply-student-prefix-backfill.mjs"], {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: databaseUrl },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { output += chunk; });
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) resolve(output);
      else reject(new Error(output || `Backfill exited with code ${code}`));
    });
  });
}

const db = await mysql.createConnection(integrationUrl.toString());
const prefixIds = [];
const studentIds = [];
let advisorId;

try {
  const suffix = randomBytes(5).toString("hex");
  const names = {
    exact: `QAE${suffix}`,
    ambiguous: `QAA${suffix}`,
    inactive: `QAI${suffix}`,
  };
  const prefixFixtures = [
    [names.exact, "student", 1],
    [names.ambiguous, "student", 1],
    [names.ambiguous, "all", 1],
    [names.inactive, "student", 0],
  ];
  for (const [name, personType, isActive] of prefixFixtures) {
    const [result] = await db.execute(
      "INSERT INTO ref_prefixes(name_th,person_type,is_active) VALUES(?,?,?)",
      [name, personType, isActive],
    );
    prefixIds.push(Number(result.insertId));
  }

  const [advisor] = await db.execute(
    `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
     VALUES(?,?,'นาย','QA Prefix','Advisor','admin')`,
    [`qa_student_prefix_${suffix}`, `disabled-${randomBytes(24).toString("hex")}`],
  );
  advisorId = Number(advisor.insertId);
  for (const [index, name] of Object.values(names).entries()) {
    const [result] = await db.execute(
      `INSERT INTO students
         (student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code)
       VALUES(?,?,'QA Prefix','Regression','ม.1',1,?,'กำลังศึกษา','studying')`,
      [`QAP${index}${suffix}`, name, advisorId],
    );
    studentIds.push(Number(result.insertId));
  }

  const firstRun = await runBackfill(integrationUrl.toString());
  const [rows] = await db.query(
    "SELECT id,prefix,prefix_id FROM students WHERE id IN (?) ORDER BY id",
    [studentIds],
  );
  const byPrefix = new Map(rows.map((row) => [row.prefix, row.prefix_id]));
  assert.equal(byPrefix.get(names.exact), prefixIds[0]);
  assert.equal(byPrefix.get(names.ambiguous), null);
  assert.equal(byPrefix.get(names.inactive), null);

  const secondRun = await runBackfill(integrationUrl.toString());
  assert.match(secondRun, /"updated": 0/);
  console.log(JSON.stringify({
    exactPrefixLinked: "passed",
    ambiguousPrefixPreserved: "passed",
    inactivePrefixPreserved: "passed",
    firstRunReported: /"migrated": true/.test(firstRun),
    idempotent: "passed",
  }));
} finally {
  if (studentIds.length) await db.query("DELETE FROM students WHERE id IN (?)", [studentIds]);
  if (advisorId) await db.execute("DELETE FROM users WHERE id=?", [advisorId]);
  if (prefixIds.length) await db.query("DELETE FROM ref_prefixes WHERE id IN (?)", [prefixIds]);
  await db.end();
}
