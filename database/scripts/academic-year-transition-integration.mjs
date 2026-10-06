import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import mysql from "mysql2/promise";
import nextEnv from "@next/env";

import {
  assertTransitionReadyForActivation,
  copyActiveAdvisorsToPreparedRooms,
  promoteStudentEnrollments,
} from "../../src/lib/academic-year-transition.ts";

nextEnv.loadEnvConfig(process.cwd());
const url = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(
  ["127.0.0.1", "localhost"].includes(url.hostname)
    && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(url.pathname),
  "INTEGRATION_TEST_DATABASE_REQUIRED",
);
url.searchParams.delete("ssl-mode");

const db = await mysql.createConnection({ namedPlaceholders: true, uri: url.toString() });
const suffix = randomBytes(5).toString("hex");
await db.beginTransaction();
try {
  const [[sourceYear]] = await db.execute(
    "SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1",
  );
  assert.ok(sourceYear, "TEST_ACTIVE_YEAR_REQUIRED");
  const [targetYear] = await db.execute(
    `INSERT INTO academic_years(buddhist_year,name,starts_on,ends_on,is_active)
     VALUES(2570,'2570','2027-05-01','2028-04-30',FALSE)`,
  );
  const [advisor] = await db.execute(
    `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
     VALUES(?,?,'นาย','QA Transition','Advisor','teacher')`,
    [`qa_year_${suffix}`, `disabled-${randomBytes(24).toString("hex")}`],
  );
  const [secondAdvisor] = await db.execute(
    `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
     VALUES(?,?,'นางสาว','QA Transition','Second Advisor','teacher')`,
    [`qa_year_2_${suffix}`, `disabled-${randomBytes(24).toString("hex")}`],
  );
  for (const [userId, code] of [[advisor.insertId, `QAY${suffix}`], [secondAdvisor.insertId, `QAZ${suffix}`]]) {
    await db.execute(
      `INSERT INTO teachers(user_id,employee_code,prefix,firstname,lastname,position_name,employment_status)
       VALUES(?,?,'นาย','QA Transition','Advisor','ครู','ปฏิบัติงาน')`,
      [userId, code],
    );
  }
  const [sourceRoom] = await db.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',1,'ม.1/1')",
    [sourceYear.id],
  );
  const [graduatingRoom] = await db.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.6',1,'ม.6/1')",
    [sourceYear.id],
  );
  const [sameLevelRoom] = await db.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',1,'ม.1/1')",
    [targetYear.insertId],
  );
  let [defaultRoom] = await db.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.2',1,'ม.2/1')",
    [targetYear.insertId],
  );
  const [manualRoom] = await db.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.2',2,'ม.2/2')",
    [targetYear.insertId],
  );
  await db.execute(
    "INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary) VALUES(?,?,TRUE),(?,?,FALSE)",
    [sourceRoom.insertId, advisor.insertId, sourceRoom.insertId, secondAdvisor.insertId],
  );
  await copyActiveAdvisorsToPreparedRooms(db, Number(sourceYear.id), Number(targetYear.insertId));
  const [copiedAdvisors] = await db.execute(
    "SELECT teacher_user_id,is_primary FROM classroom_advisors WHERE classroom_id=? ORDER BY teacher_user_id",
    [sameLevelRoom.insertId],
  );
  assert.equal(copiedAdvisors.length, 2);
  assert.equal(copiedAdvisors.filter((row) => Number(row.is_primary) === 1).length, 1);
  await db.execute(
    "DELETE FROM classroom_advisors WHERE classroom_id=? AND teacher_user_id=?",
    [sameLevelRoom.insertId, secondAdvisor.insertId],
  );
  await copyActiveAdvisorsToPreparedRooms(db, Number(sourceYear.id), Number(targetYear.insertId));
  const [[afterRerun]] = await db.execute(
    "SELECT COUNT(*) count FROM classroom_advisors WHERE classroom_id=?",
    [sameLevelRoom.insertId],
  );
  assert.equal(Number(afterRerun.count), 1);
  const studentIds = [];
  for (let index = 0; index < 2; index += 1) {
    const [student] = await db.execute(
      `INSERT INTO students
         (student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code)
       VALUES(?,'เด็กชาย','QA Transition','Student','ม.1',1,?,'กำลังศึกษา','studying')`,
      [`QAT${index}${suffix}`, advisor.insertId],
    );
    studentIds.push(Number(student.insertId));
    await db.execute(
      `INSERT INTO student_enrollments
         (academic_year_id,student_id,classroom_id,student_number,status)
       VALUES(?,?,?,?,'กำลังศึกษา')`,
      [sourceYear.id, student.insertId, sourceRoom.insertId, index + 1],
    );
  }
  const [graduatingStudent] = await db.execute(
    `INSERT INTO students
       (student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code)
     VALUES(?,'เด็กชาย','QA Transition','Graduate','ม.6',1,?,'กำลังศึกษา','studying')`,
    [`QAG${suffix}`, advisor.insertId],
  );
  await db.execute(
    `INSERT INTO student_enrollments
       (academic_year_id,student_id,classroom_id,student_number,status)
     VALUES(?,?,?,1,'กำลังศึกษา')`,
    [sourceYear.id, graduatingStudent.insertId, graduatingRoom.insertId],
  );
  await db.execute(
    `INSERT INTO student_enrollments
       (academic_year_id,student_id,classroom_id,student_number,status)
     VALUES(?,?,?,1,'กำลังศึกษา')`,
    [targetYear.insertId, studentIds[0], manualRoom.insertId],
  );

  await assert.rejects(
    () => assertTransitionReadyForActivation(db, Number(sourceYear.id), Number(targetYear.insertId)),
    /TARGET_ENROLLMENTS_INCOMPLETE/,
  );
  await db.execute("DELETE FROM classrooms WHERE id=?", [defaultRoom.insertId]);
  await assert.rejects(
    () => promoteStudentEnrollments(db, Number(sourceYear.id), Number(targetYear.insertId)),
    /TARGET_CLASSROOM_MISSING/,
  );
  const [[beforeRetry]] = await db.execute(
    "SELECT COUNT(*) count FROM student_enrollments WHERE academic_year_id=?",
    [targetYear.insertId],
  );
  assert.equal(Number(beforeRetry.count), 1);
  [defaultRoom] = await db.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.2',1,'ม.2/1')",
    [targetYear.insertId],
  );

  const firstRun = await promoteStudentEnrollments(db, Number(sourceYear.id), Number(targetYear.insertId));
  await assertTransitionReadyForActivation(db, Number(sourceYear.id), Number(targetYear.insertId));
  const secondRun = await promoteStudentEnrollments(db, Number(sourceYear.id), Number(targetYear.insertId));
  const [targetRows] = await db.execute(
    `SELECT student_id,classroom_id,student_number
     FROM student_enrollments WHERE academic_year_id=:targetYearId ORDER BY student_id`,
    { targetYearId: targetYear.insertId },
  );
  assert.equal(targetRows.length, 2);
  assert.deepEqual(
    targetRows.map((row) => [Number(row.student_id), Number(row.classroom_id), Number(row.student_number)]),
    [
      [studentIds[0], Number(manualRoom.insertId), 1],
      [studentIds[1], Number(defaultRoom.insertId), 2],
    ],
  );
  assert.equal(firstRun.createdCount, 1);
  assert.equal(firstRun.graduatedCount, 1);
  assert.equal(secondRun.createdCount, 0);
  await db.execute("UPDATE students SET current_status_code='suspended',status='จำหน่าย' WHERE id=?", [studentIds[0]]);
  await assert.rejects(
    () => assertTransitionReadyForActivation(db, Number(sourceYear.id), Number(targetYear.insertId)),
    /TARGET_STUDENT_STATUS_CHANGED/,
  );
  await db.execute("UPDATE students SET current_status_code='studying',status='กำลังศึกษา',deleted_at=NOW() WHERE id=?", [studentIds[0]]);
  await assert.rejects(
    () => assertTransitionReadyForActivation(db, Number(sourceYear.id), Number(targetYear.insertId)),
    /TARGET_STUDENT_STATUS_CHANGED/,
  );
  await db.execute("UPDATE students SET deleted_at=NULL WHERE id=?", [studentIds[0]]);
  await db.execute(
    "UPDATE student_enrollments SET status='ย้ายออก' WHERE academic_year_id=? AND student_id=?",
    [targetYear.insertId, studentIds[1]],
  );
  await assert.rejects(
    () => assertTransitionReadyForActivation(db, Number(sourceYear.id), Number(targetYear.insertId)),
    /TARGET_ENROLLMENTS_INCOMPLETE/,
  );
  await db.execute(
    "UPDATE student_enrollments SET status='กำลังศึกษา',classroom_id=?,student_number=99 WHERE academic_year_id=? AND student_id=?",
    [sourceRoom.insertId, targetYear.insertId, studentIds[1]],
  );
  await assert.rejects(
    () => assertTransitionReadyForActivation(db, Number(sourceYear.id), Number(targetYear.insertId)),
    /TARGET_CLASSROOM_YEAR_MISMATCH/,
  );
  await db.execute("DELETE FROM classroom_advisors WHERE classroom_id=?", [sameLevelRoom.insertId]);
  await db.execute(
    "UPDATE teachers SET employment_status='ย้ายออก' WHERE user_id=?",
    [advisor.insertId],
  );
  await assert.rejects(
    () => copyActiveAdvisorsToPreparedRooms(db, Number(sourceYear.id), Number(targetYear.insertId)),
    /SOURCE_ADVISOR_PRIMARY_INVALID/,
  );
  console.log(JSON.stringify({
    activationBlockedWhenIncomplete: "passed",
    activationReadyWhenComplete: "passed",
    staleInactiveOrDeletedStudentBlocked: "passed",
    copiedMultipleAdvisors: "passed",
    manualAdvisorEditPreserved: "passed",
    manualRoomPreserved: "passed",
    graduatingStudentNotPromoted: "passed",
    invalidTargetStatusBlocked: "passed",
    wrongYearClassroomBlocked: "passed",
    missingTargetRoomBlockedBeforeWrites: "passed",
    inactivePrimaryAdvisorBlocked: "passed",
    repeatSafe: "passed",
  }));
} finally {
  await db.rollback();
  const [[leftovers]] = await db.execute(
    "SELECT COUNT(*) count FROM users WHERE username IN (?,?)",
    [`qa_year_${suffix}`, `qa_year_2_${suffix}`],
  );
  await db.end();
  assert.equal(Number(leftovers.count), 0, "QA_FIXTURE_NOT_ROLLED_BACK");
}
