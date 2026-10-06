import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import nextEnv from "@next/env";
import mysql from "mysql2/promise";
import {
  closeActiveStudentEnrollment,
  reopenStudentEnrollment,
} from "../../src/lib/student-lifecycle-enrollment.ts";
import { studentAttendanceReportQuery, studentAttendanceRoomSummaryQuery } from "../../src/lib/student-attendance-report-query.ts";
import { homeroomRosterQuery } from "../../src/lib/homeroom-roster-query.ts";

nextEnv.loadEnvConfig(process.cwd());
const url = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(
  ["127.0.0.1", "localhost"].includes(url.hostname)
    && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(url.pathname),
  "INTEGRATION_TEST_DATABASE_REQUIRED",
);
url.searchParams.delete("ssl-mode");

const db = await mysql.createConnection({ namedPlaceholders: true, uri: url.toString() });
const code = `QAL${randomBytes(5).toString("hex")}`;
await db.beginTransaction();
try {
  const [[year]] = await db.execute(
    "SELECT id,DATE_FORMAT(starts_on,'%Y-%m-%d') starts_on FROM academic_years WHERE is_active=TRUE LIMIT 1",
  );
  assert.ok(year, "TEST_ACTIVE_YEAR_REQUIRED");
  const [room] = await db.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',98,'QA ม.1/98')",
    [year.id],
  );
  const [advisor] = await db.execute(
    `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
     VALUES(?,?,'นาย','QA','Advisor','teacher')`,
    [`qa_lifecycle_${code}`, `disabled-${randomBytes(24).toString("hex")}`],
  );
  const [student] = await db.execute(
    `INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code)
     VALUES(?,'เด็กชาย','QA','Lifecycle','ม.1',98,?,'กำลังศึกษา','studying')`,
    [code, advisor.insertId],
  );
  await db.execute(
    `INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status)
     VALUES(?,?,?,1,'กำลังศึกษา')`,
    [year.id, student.insertId, room.insertId],
  );
  await db.execute(
    `INSERT INTO student_status_history(student_id,academic_year_id,new_status_code,changed_on,reason)
     VALUES(?,?,'transferred',CURRENT_DATE(),'QA')`,
    [student.insertId, year.id],
  );
  const [[before]] = await db.execute(
    "SELECT COUNT(*) count FROM student_enrollments WHERE student_id=? AND academic_year_id=?",
    [student.insertId, year.id],
  );
  await closeActiveStudentEnrollment(db, Number(student.insertId), "transferred");
  const [[after]] = await db.execute(
    "SELECT COUNT(*) count,MAX(status) status,MAX(exited_at) exited_at FROM student_enrollments WHERE student_id=? AND academic_year_id=?",
    [student.insertId, year.id],
  );
  const [[statusHistory]] = await db.execute(
    "SELECT COUNT(*) count FROM student_status_history WHERE student_id=?",
    [student.insertId],
  );
  assert.equal(Number(before.count), 1);
  assert.equal(Number(after.count), 1);
  assert.equal(after.status, "ย้ายออก");
  assert.ok(after.exited_at);
  const [replacement] = await db.execute(
    `INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code)
     VALUES(?,'เด็กชาย','QA','Replacement','ม.1',98,?,'กำลังศึกษา','studying')`,
    [code.replace("QAL", "QAR"), advisor.insertId],
  );
  await db.execute(
    `INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status)
     VALUES(?,?,?,1,'กำลังศึกษา')`,
    [year.id, replacement.insertId, room.insertId],
  );
  await closeActiveStudentEnrollment(db, Number(student.insertId), "suspended");
  const [[suspended]] = await db.execute(
    "SELECT status FROM student_enrollments WHERE student_id=? AND academic_year_id=?",
    [student.insertId, year.id],
  );
  assert.equal(suspended.status, "พักการเรียน");
  const [[exitClock]] = await db.execute("SELECT DATE_FORMAT(DATE(UTC_TIMESTAMP() + INTERVAL 7 HOUR),'%Y-%m-%d') today");
  const exitTomorrow = new Date(`${exitClock.today}T00:00:00Z`);
  exitTomorrow.setUTCDate(exitTomorrow.getUTCDate() + 1);
  const [exitDayRoster] = await db.execute(studentAttendanceReportQuery("daily"), {
    classroomId: room.insertId,
    rangeStart: exitClock.today,
    rangeEnd: exitTomorrow.toISOString().slice(0, 10),
  });
  assert.ok(
    !exitDayRoster.some((row) => Number(row.id) === Number(student.insertId)),
    "without a saved record the exit date belongs outside the former enrollment period",
  );
  const [returnRoom] = await db.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',99,'QA ม.1/99')",
    [year.id],
  );
  await assert.rejects(
    reopenStudentEnrollment(db, Number(student.insertId), Number(year.id), Number(returnRoom.insertId), null),
    /RETURN_CLASSROOM_AND_NUMBER_REQUIRED/,
    "returning students require an explicitly chosen number",
  );
  const nextDate = new Date(`${year.starts_on}T00:00:00Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  const reportParams = {
    classroomId: room.insertId,
    rangeStart: year.starts_on,
    rangeEnd: nextDate.toISOString().slice(0, 10),
  };
  const [beforeReturnRoster] = await db.execute(studentAttendanceReportQuery("daily"), reportParams);
  assert.ok(
    beforeReturnRoster.some((row) => Number(row.id) === Number(student.insertId)),
    "the historical report can show the former room before return",
  );
  await reopenStudentEnrollment(
    db,
    Number(student.insertId),
    Number(year.id),
    Number(returnRoom.insertId),
    8,
  );
  const [[returned]] = await db.execute(
    `SELECT classroom_id,student_number,status,exited_at
     FROM student_enrollments WHERE student_id=? AND academic_year_id=?`,
    [student.insertId, year.id],
  );
  assert.equal(Number(returned.classroom_id), Number(returnRoom.insertId));
  assert.equal(Number(returned.student_number), 8);
  assert.equal(returned.status, "กำลังศึกษา");
  assert.equal(returned.exited_at, null);
  assert.equal(Number(statusHistory.count), 1);
  const [[historyBeforeRepeat]] = await db.execute(
    "SELECT COUNT(*) count FROM student_enrollment_history WHERE student_id=?", [student.insertId],
  );
  await reopenStudentEnrollment(db, Number(student.insertId), Number(year.id), Number(returnRoom.insertId), 8);
  const [[historyAfterRepeat]] = await db.execute(
    "SELECT COUNT(*) count FROM student_enrollment_history WHERE student_id=?", [student.insertId],
  );
  assert.equal(Number(historyAfterRepeat.count), Number(historyBeforeRepeat.count), "saving the same placement does not duplicate history");
  const [historicalRoster] = await db.execute(studentAttendanceReportQuery("daily"), reportParams);
  const historicalStudent = historicalRoster.find((row) => Number(row.id) === Number(student.insertId));
  assert.ok(historicalStudent, "the original classroom remains visible in its historical attendance report after return");
  assert.equal(Number(historicalStudent.student_number), 1, "the former student number remains visible in the old room");
  const [oldRoomRoster] = await db.execute(homeroomRosterQuery(), {
    attendanceDate: year.starts_on,
    classroomId: room.insertId,
    today: year.starts_on,
  });
  assert.ok(
    oldRoomRoster.some((row) => Number(row.id) === Number(student.insertId)),
    "an unsaved former-room roster remains available for its own date",
  );
  const schoolDate = (offset) => {
    const date = new Date(`${year.starts_on}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };
  await db.execute(
    "UPDATE student_enrollment_history SET exited_at=? WHERE student_id=? AND classroom_id=?",
    [schoolDate(3), student.insertId, room.insertId],
  );
  await db.execute(
    "UPDATE student_enrollments SET enrolled_at=? WHERE student_id=? AND academic_year_id=?",
    [schoolDate(5), student.insertId, year.id],
  );
  const [[term]] = await db.execute("SELECT id FROM terms WHERE academic_year_id=? LIMIT 1", [year.id]);
  assert.ok(term, "TEST_TERM_REQUIRED");
  for (const day of [schoolDate(1), schoolDate(4)]) {
    await db.execute(
      `INSERT INTO student_attendance_sessions
         (attendance_date,academic_year_id,term_id,classroom_id,homeroom_teacher_id,status)
       VALUES(?,?,?,?,?,'submitted')`,
      [day, year.id, term.id, room.insertId, advisor.insertId],
    );
  }
  const [monthlyRoster] = await db.execute(studentAttendanceReportQuery("monthly"), {
    classroomId: room.insertId,
    rangeStart: schoolDate(0),
    rangeEnd: schoolDate(7),
  });
  const formerRoom = monthlyRoster.find((row) => Number(row.id) === Number(student.insertId));
  assert.equal(Number(formerRoom?.expected_count), 1, "monthly student-days exclude sessions during the inactive gap");
  const [[clock]] = await db.execute("SELECT DATE_FORMAT(DATE(UTC_TIMESTAMP() + INTERVAL 7 HOUR),'%Y-%m-%d') today");
  const tomorrow = new Date(`${clock.today}T00:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  await db.execute(
    "UPDATE student_enrollment_history SET exited_at=? WHERE student_id=? AND classroom_id=?",
    [clock.today, student.insertId, room.insertId],
  );
  await db.execute(
    "UPDATE student_enrollments SET enrolled_at=? WHERE student_id=? AND academic_year_id=?",
    [clock.today, student.insertId, year.id],
  );
  const [saved] = await db.execute(
    `INSERT INTO student_attendance_sessions
       (attendance_date,academic_year_id,term_id,classroom_id,homeroom_teacher_id,status)
     VALUES(?,?,?,?,?,'submitted')`,
    [clock.today, year.id, term.id, room.insertId, advisor.insertId],
  );
  await db.execute(
    `INSERT INTO student_attendance_records(session_id,student_id,status,recorded_by_teacher_id)
     VALUES(?,?,'มาเรียน',?)`,
    [saved.insertId, student.insertId, advisor.insertId],
  );
  const [schoolDay] = await db.execute(studentAttendanceReportQuery("daily"), {
    classroomId: null,
    rangeStart: clock.today,
    rangeEnd: tomorrow.toISOString().slice(0, 10),
  });
  const sameDayRows = schoolDay.filter((row) => Number(row.id) === Number(student.insertId));
  assert.equal(sameDayRows.length, 1, "a confirmed old-room record wins over the new room on the same day");
  assert.equal(Number(sameDayRows[0].classroom_id), Number(room.insertId));
  const [savedOldRoomRoster] = await db.execute(homeroomRosterQuery(), {
    attendanceDate: clock.today,
    classroomId: room.insertId,
    today: clock.today,
  });
  assert.ok(
    savedOldRoomRoster.some((row) => Number(row.id) === Number(student.insertId)),
    "the former room can still open its saved result on the day the student moves",
  );
  const [newRoomSameDayRoster] = await db.execute(homeroomRosterQuery(), {
    attendanceDate: clock.today,
    classroomId: returnRoom.insertId,
    today: clock.today,
  });
  assert.ok(
    !newRoomSameDayRoster.some((row) => Number(row.id) === Number(student.insertId)),
    "a student already confirmed in the former room cannot be checked twice in the new room that day",
  );
  const [roomSummary] = await db.execute(studentAttendanceRoomSummaryQuery(), {
    academicYearId: year.id,
    classroomId: null,
    rangeStart: clock.today,
    rangeEnd: tomorrow.toISOString().slice(0, 10),
  });
  const oldSummary = roomSummary.find((row) => Number(row.classroom_id) === Number(room.insertId));
  assert.equal(Number(oldSummary?.student_count), 1, "the daily room-summary PDF keeps confirmed former-room membership");
  assert.equal(Number(oldSummary?.present_count), 1);
  await assert.rejects(
    closeActiveStudentEnrollment(db, Number(replacement.insertId), "transferred", schoolDate(-1)),
    /STUDENT_EXIT_DATE_OUTSIDE_ENROLLMENT/,
  );
  await assert.rejects(
    closeActiveStudentEnrollment(db, Number(replacement.insertId), "transferred", tomorrow.toISOString().slice(0, 10)),
    /STUDENT_EXIT_DATE_OUTSIDE_ENROLLMENT/,
  );
  await closeActiveStudentEnrollment(db, Number(replacement.insertId), "transferred", schoolDate(2));
  const [[datedExit]] = await db.execute(
    "SELECT DATE_FORMAT(exited_at,'%Y-%m-%d') exited_at FROM student_enrollments WHERE student_id=? AND academic_year_id=?",
    [replacement.insertId, year.id],
  );
  assert.equal(datedExit.exited_at, schoolDate(2), "the selected exit date closes the enrollment on that date, not today");
  const [[datedHistory]] = await db.execute(
    "SELECT DATE_FORMAT(exited_at,'%Y-%m-%d') exited_at FROM student_enrollment_history WHERE student_id=? ORDER BY id DESC LIMIT 1",
    [replacement.insertId],
  );
  assert.equal(datedHistory.exited_at, schoolDate(2));
  await reopenStudentEnrollment(db, Number(student.insertId), Number(year.id), Number(returnRoom.insertId), null);
  const [[unnumbered]] = await db.execute(
    "SELECT student_number,status FROM student_enrollments WHERE student_id=? AND academic_year_id=?",
    [student.insertId, year.id],
  );
  assert.equal(unnumbered.student_number, null, "a DMC placement can leave an active student's number pending assignment");
  assert.equal(unnumbered.status, "กำลังศึกษา");
  console.log(JSON.stringify({
    outcome: "student_lifecycle_integration_passed",
    afterEnrollmentRows: Number(after.count),
    beforeEnrollmentRows: Number(before.count),
    statusHistoryRows: Number(statusHistory.count),
  }));
} finally {
  await db.rollback();
  await db.end();
}
