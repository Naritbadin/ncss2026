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

function runMigration(databaseUrl) {
  return new Promise((resolve, reject) => {
    let output = "";
    const child = spawn(
      process.execPath,
      ["database/scripts/apply-advisor-integrity.mjs"],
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
      else reject(new Error(output || `Advisor integrity migration exited with code ${code}`));
    });
  });
}

const db = await mysql.createConnection(integrationUrl.toString());
const classroomIds = [];
const userIds = [];
let yearId = null;

try {
  const suffix = randomBytes(6).toString("hex");
  const [[indexState]] = await db.query(
    `SELECT COUNT(*) count
     FROM information_schema.statistics
     WHERE table_schema=DATABASE()
       AND table_name='classroom_advisors'
       AND index_name='uq_classroom_advisors_one_primary'`,
  );
  const constraintAlreadyInstalled = Number(indexState.count) === 1;

  const [[yearRow]] = await db.query(
    "SELECT GREATEST(COALESCE(MAX(buddhist_year),2600),2600)+1 next_year FROM academic_years",
  );
  const buddhistYear = Number(yearRow.next_year);
  const gregorianYear = buddhistYear - 543;
  const [yearResult] = await db.execute(
    `INSERT INTO academic_years(buddhist_year,name,starts_on,ends_on,is_active)
     VALUES(?,?,?, ?,FALSE)`,
    [buddhistYear, `QA ${suffix}`, `${gregorianYear}-01-01`, `${gregorianYear}-12-31`],
  );
  yearId = Number(yearResult.insertId);

  for (const [room, label] of [[1, "duplicate"], [2, "missing"]]) {
    const [classroomResult] = await db.execute(
      `INSERT INTO classrooms(academic_year_id,class_level,room,name)
       VALUES(?,?,?,?)`,
      [yearId, "QA", room, `QA ${label} ${suffix}`],
    );
    classroomIds.push(Number(classroomResult.insertId));
  }

  for (let index = 1; index <= 5; index += 1) {
    const [userResult] = await db.execute(
      `INSERT INTO users(username,password_hash,firstname,lastname,role)
       VALUES(?,?,?,'Advisor integrity','teacher')`,
      [`qa_advisor_integrity_${suffix}_${index}`, `disabled-${randomBytes(24).toString("hex")}`, `QA ${index}`],
    );
    userIds.push(Number(userResult.insertId));
  }

  const [duplicateRoomId, missingRoomId] = classroomIds;
  await db.execute(
    `INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary)
     VALUES(?,?,TRUE),(?,?,?)`,
    [
      duplicateRoomId,
      userIds[0],
      duplicateRoomId,
      userIds[1],
      constraintAlreadyInstalled ? false : true,
    ],
  );
  await db.execute(
    `INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary)
     VALUES(?,?,?),(?,?,FALSE)`,
    [
      missingRoomId,
      userIds[2],
      constraintAlreadyInstalled ? true : false,
      missingRoomId,
      userIds[3],
    ],
  );

  if (!constraintAlreadyInstalled) {
    await assert.rejects(
      runMigration(integrationUrl.toString()),
      /ADVISOR_PRIMARY_REVIEW_REQUIRED: 2 classrooms/,
      "ambiguous legacy choices must stop the migration",
    );
    const [unchanged] = await db.query(
      `SELECT classroom_id,SUM(CASE WHEN is_primary=TRUE THEN 1 ELSE 0 END) primary_count
       FROM classroom_advisors
       WHERE classroom_id IN (?,?)
       GROUP BY classroom_id
       ORDER BY classroom_id`,
      classroomIds,
    );
    assert.deepEqual(unchanged.map((row) => Number(row.primary_count)), [2, 0]);
    await db.execute(
      "UPDATE classroom_advisors SET is_primary=(teacher_user_id=?) WHERE classroom_id=?",
      [userIds[1], duplicateRoomId],
    );
    await db.execute(
      "UPDATE classroom_advisors SET is_primary=(teacher_user_id=?) WHERE classroom_id=?",
      [userIds[3], missingRoomId],
    );
  }

  const firstRun = await runMigration(integrationUrl.toString());
  assert.match(firstRun, /"migrated": true/);

  const [roomStates] = await db.query(
    `SELECT classroom_id,COUNT(*) advisor_count,SUM(is_primary=TRUE) primary_count
     FROM classroom_advisors
     WHERE classroom_id IN (?,?)
     GROUP BY classroom_id
     ORDER BY classroom_id`,
    classroomIds,
  );
  assert.deepEqual(
    roomStates.map((row) => ({
      advisorCount: Number(row.advisor_count),
      primaryCount: Number(row.primary_count),
    })),
    [
      { advisorCount: 2, primaryCount: 1 },
      { advisorCount: 2, primaryCount: 1 },
    ],
    "every non-empty advisor roster must have exactly one primary after migration",
  );
  if (!constraintAlreadyInstalled) {
    const [chosenPrimaries] = await db.query(
      "SELECT classroom_id,teacher_user_id FROM classroom_advisors WHERE classroom_id IN (?,?) AND is_primary=TRUE ORDER BY classroom_id",
      classroomIds,
    );
    assert.deepEqual(
      chosenPrimaries.map((row) => Number(row.teacher_user_id)),
      [userIds[1], userIds[3]],
      "migration must preserve the school's selected primary advisors",
    );
  }

  await assert.rejects(
    db.execute(
      "INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary) VALUES(?,?,TRUE)",
      [duplicateRoomId, userIds[4]],
    ),
    (error) => error?.code === "ER_DUP_ENTRY",
    "the database must reject a second primary advisor",
  );
  await db.execute(
    "INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary) VALUES(?,?,FALSE)",
    [duplicateRoomId, userIds[4]],
  );

  const [[column]] = await db.query(
    `SELECT is_nullable,column_default,generation_expression
     FROM information_schema.columns
     WHERE table_schema=DATABASE()
       AND table_name='classroom_advisors'
       AND column_name='primary_classroom_id'`,
  );
  assert.equal(String(column.IS_NULLABLE ?? column.is_nullable).toUpperCase(), "YES");
  assert.match(
    String(column.GENERATION_EXPRESSION ?? column.generation_expression),
    /classroom_id/i,
  );

  const secondRun = await runMigration(integrationUrl.toString());
  assert.match(secondRun, /"migrated": true/);
  console.log(JSON.stringify({
    coAdvisorsAllowed: "passed",
    duplicatePrimaryRejected: "passed",
    ambiguousRowsRejected: constraintAlreadyInstalled ? "not applicable: constraint already installed" : "passed",
    schoolChoicePreserved: constraintAlreadyInstalled ? "not applicable: constraint already installed" : "passed",
    migrationIdempotent: "passed",
  }));
} finally {
  if (classroomIds.length) {
    const placeholders = classroomIds.map(() => "?").join(",");
    await db.execute(`DELETE FROM classroom_advisors WHERE classroom_id IN (${placeholders})`, classroomIds);
    await db.execute(`DELETE FROM classrooms WHERE id IN (${placeholders})`, classroomIds);
  }
  if (userIds.length) {
    const placeholders = userIds.map(() => "?").join(",");
    await db.execute(`DELETE FROM users WHERE id IN (${placeholders})`, userIds);
  }
  if (yearId) await db.execute("DELETE FROM academic_years WHERE id=?", [yearId]);
  await db.end();
}
