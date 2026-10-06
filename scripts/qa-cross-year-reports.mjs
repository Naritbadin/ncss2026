import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";

import nextEnv from "@next/env";
import { chromium } from "@playwright/test";
import mysql from "mysql2/promise";
import { studentAttendanceReportQuery } from "../src/lib/student-attendance-report-query.ts";

nextEnv.loadEnvConfig(process.cwd());
const baseUrl = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3102";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(baseUrl).hostname), "LOCALHOST_ONLY");
const databaseUrl = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(
  ["localhost", "127.0.0.1"].includes(databaseUrl.hostname)
    && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(databaseUrl.pathname),
  "TEST_DATABASE_REQUIRED",
);
databaseUrl.searchParams.delete("ssl-mode");

const db = await mysql.createConnection({ uri: databaseUrl.toString(), namedPlaceholders: true });
const token = randomBytes(5).toString("hex");
const fixture = {
  createdHistoricTerm: false,
  createdHistoricYear: false,
  historicRoomId: null,
  currentRoomId: null,
  sessionId: null,
  studentAccountId: null,
  studentId: null,
  termId: null,
  userId: null,
  userIds: [],
  teacherUserIds: [],
  yearId: null,
};
let browser;
const pdfPaths = [];

function sessionCookie(userId, accountType = "staff") {
  const issuedAt = Date.now();
  const payload = Buffer.from(JSON.stringify({
    accountType,
    expiresAt: issuedAt + (8 * 60 * 60 * 1000),
    issuedAt,
    remember: false,
    sessionVersion: 0,
    userId,
  })).toString("base64url");
  return `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}`;
}

function shiftYear(date, offset) {
  const [year, month, day] = String(date).split("-").map(Number);
  return `${year + offset}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function nextDay(date) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

try {
  const [[activeYear]] = await db.query(
    "SELECT id,buddhist_year,DATE_FORMAT(starts_on,'%Y-%m-%d') starts_on,DATE_FORMAT(ends_on,'%Y-%m-%d') ends_on FROM academic_years WHERE is_active=TRUE LIMIT 1",
  );
  assert.ok(activeYear, "TEST_ACTIVE_YEAR_REQUIRED");
  const historicBuddhistYear = Number(activeYear.buddhist_year) - 1;
  let [[historicYear]] = await db.query(
    "SELECT id,DATE_FORMAT(starts_on,'%Y-%m-%d') starts_on,DATE_FORMAT(ends_on,'%Y-%m-%d') ends_on FROM academic_years WHERE buddhist_year=? LIMIT 1",
    [historicBuddhistYear],
  );
  if (!historicYear) {
    const historicStart = shiftYear(activeYear.starts_on, -1);
    const historicEnd = shiftYear(activeYear.ends_on, -1);
    const [created] = await db.execute(
      "INSERT INTO academic_years(buddhist_year,name,starts_on,ends_on,is_active) VALUES(?,?,?,?,FALSE)",
      [historicBuddhistYear, String(historicBuddhistYear), historicStart, historicEnd],
    );
    fixture.createdHistoricYear = true;
    historicYear = { id: created.insertId, starts_on: historicStart, ends_on: historicEnd };
  }
  fixture.yearId = Number(historicYear.id);
  let [[historicTerm]] = await db.query(
    "SELECT id FROM terms WHERE academic_year_id=? ORDER BY term_no LIMIT 1",
    [historicYear.id],
  );
  if (!historicTerm) {
    const [created] = await db.execute(
      "INSERT INTO terms(academic_year_id,term_no,starts_on,ends_on,is_active) VALUES(?,1,?,?,FALSE)",
      [historicYear.id, historicYear.starts_on, historicYear.ends_on],
    );
    fixture.createdHistoricTerm = true;
    historicTerm = { id: created.insertId };
  }
  fixture.termId = Number(historicTerm.id);

  const [[roomChoice]] = await db.query(
    `SELECT candidate room
     FROM (SELECT 90 candidate UNION ALL SELECT 91 UNION ALL SELECT 92 UNION ALL SELECT 93 UNION ALL SELECT 94 UNION ALL SELECT 95 UNION ALL SELECT 96 UNION ALL SELECT 97 UNION ALL SELECT 98 UNION ALL SELECT 99) choices
     WHERE NOT EXISTS (SELECT 1 FROM classrooms c WHERE c.academic_year_id IN (?,?) AND c.room=candidate)
     LIMIT 1`,
    [historicYear.id, activeYear.id],
  );
  assert.ok(roomChoice, "TEST_ROOM_NUMBER_REQUIRED");
  const roomNumber = Number(roomChoice.room);
  const [historicRoom] = await db.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',?,?)",
    [historicYear.id, roomNumber, `ม.1/${roomNumber}`],
  );
  fixture.historicRoomId = Number(historicRoom.insertId);
  const [currentRoom] = await db.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.2',?,?)",
    [activeYear.id, roomNumber, `ม.2/${roomNumber}`],
  );
  fixture.currentRoomId = Number(currentRoom.insertId);

  const [user] = await db.execute(
    "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Cross Year Reports','admin')",
    [`qa_cross_year_${token}`, `disabled-${randomBytes(24).toString("hex")}`],
  );
  fixture.userId = Number(user.insertId);
  fixture.userIds.push(Number(user.insertId));
  const roleUsers = {};
  for (const [label, role] of [["executive", "executive"], ["teacher", "teacher"], ["trainee", "trainee"], ["outsider", "teacher"]]) {
    const [created] = await db.execute(
      "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA',?,?)",
      [`qa_cross_year_${label}_${token}`, `disabled-${randomBytes(24).toString("hex")}`, `Cross Year ${label}`, role],
    );
    roleUsers[label] = Number(created.insertId);
    fixture.userIds.push(Number(created.insertId));
    if (role === "teacher" || role === "trainee") {
      await db.execute(
        "INSERT INTO teachers(user_id,employee_code,prefix,firstname,lastname,position_name,employment_status,training_starts_on,training_ends_on) VALUES(?,?,'นาย','QA',?,'ครู','ปฏิบัติงาน','2020-01-01','2099-12-31')",
        [created.insertId, `QCY${label.slice(0, 3)}${token}`, `Cross Year ${label}`],
      );
      fixture.teacherUserIds.push(Number(created.insertId));
    }
  }
  await db.execute(
    "INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary) VALUES(?,?,TRUE),(?,?,FALSE)",
    [historicRoom.insertId, roleUsers.teacher, historicRoom.insertId, roleUsers.trainee],
  );
  const [student] = await db.execute(
    "INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code) VALUES(?,'เด็กชาย','Crossyear',?,'ม.2',?,?,'กำลังศึกษา','studying')",
    [`QCY${token}`, token, roomNumber, user.insertId],
  );
  fixture.studentId = Number(student.insertId);
  const [studentAccount] = await db.execute(
    "INSERT INTO student_accounts(student_id,username,password_hash,force_password_change) VALUES(?,?,?,FALSE)",
    [student.insertId, `qa_cross_year_student_${token}`, `disabled-${randomBytes(24).toString("hex")}`],
  );
  fixture.studentAccountId = Number(studentAccount.insertId);
  await db.execute(
    "INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status,enrolled_at) VALUES(?,?,?,1,'กำลังศึกษา',?),(?,?,?,1,'กำลังศึกษา',?)",
    [historicYear.id, student.insertId, historicRoom.insertId, historicYear.starts_on, activeYear.id, student.insertId, currentRoom.insertId, activeYear.starts_on],
  );

  const reportDate = nextDay(historicYear.starts_on);
  const [session] = await db.execute(
    "INSERT INTO student_attendance_sessions(attendance_date,academic_year_id,term_id,classroom_id,homeroom_teacher_id,status) VALUES(?,?,?,?,?,'submitted')",
    [reportDate, historicYear.id, historicTerm.id, historicRoom.insertId, user.insertId],
  );
  fixture.sessionId = Number(session.insertId);
  await db.execute(
    "INSERT INTO student_attendance_records(session_id,student_id,status,note,recorded_by_teacher_id) VALUES(?,?,'ขาด','QA cross-year absence',?)",
    [session.insertId, student.insertId, user.insertId],
  );
  const [directRows] = await db.execute(
    studentAttendanceReportQuery("daily"),
    { classroomId: null, rangeStart: reportDate, rangeEnd: nextDay(reportDate) },
  );
  assert.ok(
    directRows.some((row) => Number(row.id) === Number(student.insertId) && Number(row.classroom_id) === Number(historicRoom.insertId)),
    "shared daily report query must return the student in the historic classroom",
  );

  browser = await chromium.launch();
  const context = await browser.newContext();
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: sessionCookie(user.insertId) }]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const routes = [
    `/reports/attendance?view=daily&date=${reportDate}&classroomId=${historicRoom.insertId}`,
    `/reports/attendance?view=monthly&month=${reportDate.slice(0, 7)}&classroomId=${historicRoom.insertId}`,
    `/reports/attendance/students/${student.insertId}?classroomId=${historicRoom.insertId}&month=${reportDate.slice(0, 7)}`,
    `/reports/print/student-attendance?view=daily&date=${reportDate}&classroomId=${historicRoom.insertId}`,
  ];
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    for (const route of routes) {
      const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded" });
      assert.equal(response.status(), 200, `screen HTTP status ${route}`);
      await page.locator("main").getByText(`Crossyear ${token}`, { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 15_000 });
      const mainText = await page.locator("main").innerText();
      assert.ok(mainText.includes(token), `historic report must include the prior-year student: ${route}\n${mainText.slice(0, 1200)}`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2), `screen must not overflow: ${route}`);
    }
  }
  assert.deepEqual(errors, [], "cross-year report screens must not throw runtime errors");

  for (const [view, query] of [["daily", `date=${reportDate}`], ["monthly", `month=${reportDate.slice(0, 7)}`]]) {
    const response = await context.request.get(`${baseUrl}/reports/export/student-attendance.csv?view=${view}&${query}&classroomId=${historicRoom.insertId}`);
    assert.equal(response.status(), 200);
    const csv = await response.text();
    assert.ok(csv.includes(token), `${view} CSV must preserve prior-year room membership`);
    assert.ok(csv.includes(`ม.1/${roomNumber}`), `${view} CSV must use the historic classroom, not the current classroom`);
  }

  await mkdir("tmp/pdfs", { recursive: true });
  for (const [name, query] of [
    ["student-attendance-day", `date=${reportDate}`],
    ["student-attendance-room-day", `date=${reportDate}&classroomId=${historicRoom.insertId}`],
    ["student-attendance-absent", `date=${reportDate}&status=all`],
    ["student-attendance-room", `month=${reportDate.slice(0, 7)}&classroomId=${historicRoom.insertId}`],
  ]) {
    const response = await context.request.get(`${baseUrl}/reports/pdf/${name}?${query}`);
    assert.equal(response.status(), 200, `${name} HTTP status`);
    assert.match(response.headers()["content-type"], /application\/pdf/);
    const bytes = await response.body();
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
    const pdfPath = `tmp/pdfs/cross-year-${name}-${token}.pdf`;
    pdfPaths.push(pdfPath);
    await writeFile(pdfPath, bytes);
  }
  for (const role of ["teacher", "trainee"]) {
    const headers = { cookie: `ncss_session=${sessionCookie(roleUsers[role])}` };
    const roomPdf = await context.request.get(
      `${baseUrl}/reports/pdf/student-attendance-room-day?date=${reportDate}&classroomId=${historicRoom.insertId}`,
      { headers, maxRedirects: 0 },
    );
    assert.equal(roomPdf.status(), 200, `${role} advisor can download the historic room PDF`);
    const scopedCsv = await context.request.get(
      `${baseUrl}/reports/export/student-attendance.csv?view=daily&date=${reportDate}&classroomId=${historicRoom.insertId}`,
      { headers, maxRedirects: 0 },
    );
    assert.equal(scopedCsv.status(), 200);
    assert.ok((await scopedCsv.text()).includes(token), `${role} advisor CSV includes the historic advisee`);
  }
  const executivePdf = await context.request.get(
    `${baseUrl}/reports/pdf/student-attendance-day?date=${reportDate}`,
    { headers: { cookie: `ncss_session=${sessionCookie(roleUsers.executive)}` }, maxRedirects: 0 },
  );
  assert.equal(executivePdf.status(), 200, "executive can download the school-wide historic PDF");
  const outsiderHeaders = { cookie: `ncss_session=${sessionCookie(roleUsers.outsider)}` };
  const outsiderPdf = await context.request.get(
    `${baseUrl}/reports/pdf/student-attendance-room-day?date=${reportDate}&classroomId=${historicRoom.insertId}`,
    { headers: outsiderHeaders, maxRedirects: 0 },
  );
  assert.equal(outsiderPdf.status(), 404, "teacher outside the room cannot download its PDF");
  const outsiderCsv = await context.request.get(
    `${baseUrl}/reports/export/student-attendance.csv?view=daily&date=${reportDate}&classroomId=${historicRoom.insertId}`,
    { headers: outsiderHeaders, maxRedirects: 0 },
  );
  assert.equal(outsiderCsv.status(), 200);
  assert.ok(!(await outsiderCsv.text()).includes(token), "teacher outside the room receives no student rows");
  const teacherSchoolPdf = await context.request.get(
    `${baseUrl}/reports/pdf/student-attendance-day?date=${reportDate}`,
    { headers: { cookie: `ncss_session=${sessionCookie(roleUsers.teacher)}` }, maxRedirects: 0 },
  );
  assert.equal(teacherSchoolPdf.status(), 307, "teacher cannot download the school-wide PDF");
  assert.equal(new URL(teacherSchoolPdf.headers().location, baseUrl).pathname, "/teacher");
  const studentExport = await context.request.get(
    `${baseUrl}/reports/export/student-attendance.csv?view=daily&date=${reportDate}&classroomId=${historicRoom.insertId}`,
    { headers: { cookie: `ncss_session=${sessionCookie(studentAccount.insertId, "student")}` }, maxRedirects: 0 },
  );
  assert.equal(studentExport.status(), 307, "student cannot download staff report exports");
  assert.equal(new URL(studentExport.headers().location, baseUrl).pathname, "/student");
  const anonymousContext = await browser.newContext();
  const anonymousExport = await anonymousContext.request.get(
    `${baseUrl}/reports/pdf/student-attendance-day?date=${reportDate}`,
    { maxRedirects: 0 },
  );
  assert.equal(anonymousExport.status(), 307, "anonymous user must sign in before downloading reports");
  assert.equal(new URL(anonymousExport.headers().location, baseUrl).pathname, "/login");
  await anonymousContext.close();
  console.log(JSON.stringify({
    csvExports: 2,
    desktop: "passed",
    fixtureDatabase: "isolated_test",
    historicBuddhistYear,
    historicClassroom: `ม.1/${roomNumber}`,
    mobile: "passed",
    pdfDownloads: 4,
    reportPermissions: "passed",
    reportDate,
  }));
} finally {
  await browser?.close();
  if (fixture.sessionId) {
    await db.execute("DELETE FROM student_attendance_records WHERE session_id=?", [fixture.sessionId]);
    await db.execute("DELETE FROM student_attendance_sessions WHERE id=?", [fixture.sessionId]);
  }
  if (fixture.studentId) {
    await db.execute("DELETE FROM student_accounts WHERE student_id=?", [fixture.studentId]);
    await db.execute("DELETE FROM student_enrollment_history WHERE student_id=?", [fixture.studentId]);
    await db.execute("DELETE FROM student_enrollments WHERE student_id=?", [fixture.studentId]);
    await db.execute("DELETE FROM students WHERE id=?", [fixture.studentId]);
  }
  for (const classroomId of [fixture.currentRoomId, fixture.historicRoomId]) {
    if (classroomId) await db.execute("DELETE FROM classroom_advisors WHERE classroom_id=?", [classroomId]);
    if (classroomId) await db.execute("DELETE FROM classrooms WHERE id=?", [classroomId]);
  }
  for (const userId of fixture.teacherUserIds) await db.execute("DELETE FROM teachers WHERE user_id=?", [userId]);
  for (const userId of fixture.userIds) await db.execute("DELETE FROM users WHERE id=?", [userId]);
  if (fixture.createdHistoricTerm && fixture.termId) await db.execute("DELETE FROM terms WHERE id=?", [fixture.termId]);
  if (fixture.createdHistoricYear && fixture.yearId) await db.execute("DELETE FROM academic_years WHERE id=?", [fixture.yearId]);
  await db.end();
  await Promise.all(pdfPaths.map((pdfPath) => rm(pdfPath, { force: true })));
  console.log(JSON.stringify({ crossYearReportFixtureCleanup: "complete" }));
}
