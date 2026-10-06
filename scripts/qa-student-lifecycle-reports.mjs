import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";

import nextEnv from "@next/env";
import { chromium } from "@playwright/test";
import mysql from "mysql2/promise";
import { reopenStudentEnrollment } from "../src/lib/student-lifecycle-enrollment.ts";

nextEnv.loadEnvConfig(process.cwd());
const baseUrl = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3102";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(baseUrl).hostname), "LOCALHOST_ONLY");
const url = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname)
  && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(url.pathname), "TEST_DATABASE_REQUIRED");
url.searchParams.delete("ssl-mode");
const db = await mysql.createConnection({ uri: url.toString(), namedPlaceholders: true });
const fixture = { userId: null, studentId: null, roomIds: [], sessionId: null };
const token = randomBytes(5).toString("hex");
const pdfPaths = [];
let browser;
try {
  const [[year]] = await db.query("SELECT id,DATE_FORMAT(starts_on,'%Y-%m-%d') starts_on FROM academic_years WHERE is_active=TRUE LIMIT 1");
  assert.ok(year, "TEST_ACTIVE_YEAR_REQUIRED");
  const [[term]] = await db.query("SELECT id FROM terms WHERE academic_year_id=? LIMIT 1", [year.id]);
  assert.ok(term, "TEST_TERM_REQUIRED");
  const [user] = await db.execute(
    "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Lifecycle Reports','admin')",
    [`qa_lifecycle_reports_${token}`, `disabled-${randomBytes(24).toString("hex")}`],
  );
  fixture.userId = user.insertId;
  for (const room of [87, 88]) {
    const [result] = await db.execute("INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',?,?)", [year.id, room, `ม.1/${room}`]);
    fixture.roomIds.push(result.insertId);
  }
  const [student] = await db.execute(
    "INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code) VALUES(?,'เด็กชาย','นักเรียน','ทดสอบย้ายห้อง','ม.1',87,?,'กำลังศึกษา','studying')",
    [`QLR${token}`, user.insertId],
  );
  fixture.studentId = student.insertId;
  await db.execute("INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status,enrolled_at) VALUES(?,?,?,1,'กำลังศึกษา',?)", [year.id, student.insertId, fixture.roomIds[0], year.starts_on]);
  const date = new Date(`${year.starts_on}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  const session = { classroom_id: fixture.roomIds[0], date: date.toISOString().slice(0, 10), student_id: student.insertId };
  const [saved] = await db.execute("INSERT INTO student_attendance_sessions(attendance_date,academic_year_id,term_id,classroom_id,homeroom_teacher_id,status) VALUES(?,?,?,?,?,'submitted')", [session.date, year.id, term.id, session.classroom_id, user.insertId]);
  fixture.sessionId = saved.insertId;
  await db.execute("INSERT INTO student_attendance_records(session_id,student_id,status,recorded_by_teacher_id) VALUES(?,?,'ขาด',?)", [saved.insertId, student.insertId, user.insertId]);
  await db.beginTransaction();
  await reopenStudentEnrollment(db, student.insertId, year.id, fixture.roomIds[1], 2);
  await db.commit();
  const [[admin]] = await db.query("SELECT id,session_version FROM users WHERE id=?", [fixture.userId]);
  const payload = Buffer.from(JSON.stringify({
    accountType: "staff", issuedAt: Date.now(), sessionVersion: Number(admin.session_version), userId: Number(admin.id),
  })).toString("base64url");
  const signature = createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex");
  browser = await chromium.launch();
  const context = await browser.newContext();
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: `${payload}.${signature}` }]);
  await mkdir("tmp/pdfs", { recursive: true });
  for (const [name, query] of [
    ["student-attendance-day", `date=${session.date}`],
    ["student-attendance-room-day", `date=${session.date}&classroomId=${session.classroom_id}`],
    ["student-attendance-absent", `date=${session.date}&status=all`],
  ]) {
    const response = await context.request.get(`${baseUrl}/reports/pdf/${name}?${query}`);
    assert.equal(response.status(), 200, `${name} HTTP status`);
    assert.match(response.headers()["content-type"], /application\/pdf/);
    const bytes = await response.body();
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
    const pdfPath = `tmp/pdfs/lifecycle-${name}-${token}.pdf`;
    pdfPaths.push(pdfPath);
    await writeFile(pdfPath, bytes);
  }
  const errors = [];
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    for (const route of [
      `/reports/attendance?view=daily&date=${session.date}&classroomId=${session.classroom_id}`,
      `/reports/attendance?view=monthly&month=${session.date.slice(0, 7)}&classroomId=${session.classroom_id}`,
      `/reports/attendance/students/${session.student_id}?classroomId=${session.classroom_id}&month=${session.date.slice(0, 7)}`,
      `/reports/print/student-attendance?view=daily&date=${session.date}&classroomId=${session.classroom_id}`,
    ]) {
      const page = await context.newPage();
      page.on("pageerror", error => errors.push(`${viewport.width} ${route}: ${error.message}`));
      try {
        await page.setViewportSize(viewport);
        const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "load" });
        assert.equal(response.status(), 200, `screen HTTP status ${route}`);
        await page.getByText("ทดสอบย้ายห้อง", { exact: false }).filter({ visible: true }).first().waitFor();
        assert.equal(await page.locator("main").count(), 1);
        assert.ok((await page.locator("main").innerText()).includes("ทดสอบย้ายห้อง"), "the former-room report must include the moved student");
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2), "screen must not overflow");
      } finally {
        await page.close();
      }
    }
  }
  assert.deepEqual(errors, [], "report screens must not throw runtime errors");
  for (const [view, query] of [["daily", `date=${session.date}`], ["monthly", `month=${session.date.slice(0, 7)}`]]) {
    const response = await context.request.get(`${baseUrl}/reports/export/student-attendance.csv?view=${view}&${query}&classroomId=${session.classroom_id}`);
    assert.equal(response.status(), 200);
    assert.ok((await response.text()).includes("ทดสอบย้ายห้อง"), "CSV preserves former-room membership");
  }
  console.log(JSON.stringify({ reportScreens: "passed", desktop: "passed", mobile: "passed", print: "passed", csvExports: 2, pdfDownloads: 3, fixtureDatabase: "isolated_test" }));
} finally {
  await browser?.close();
  await db.rollback();
  if (fixture.sessionId) {
    await db.execute("DELETE FROM student_attendance_records WHERE session_id=?", [fixture.sessionId]);
    await db.execute("DELETE FROM student_attendance_sessions WHERE id=?", [fixture.sessionId]);
  }
  if (fixture.studentId) {
    await db.execute("DELETE FROM student_enrollment_history WHERE student_id=?", [fixture.studentId]);
    await db.execute("DELETE FROM student_enrollments WHERE student_id=?", [fixture.studentId]);
    await db.execute("DELETE FROM students WHERE id=?", [fixture.studentId]);
  }
  for (const id of fixture.roomIds) await db.execute("DELETE FROM classrooms WHERE id=?", [id]);
  if (fixture.userId) await db.execute("DELETE FROM users WHERE id=?", [fixture.userId]);
  await db.end();
  await Promise.all(pdfPaths.map((pdfPath) => rm(pdfPath, { force: true })));
  console.log(JSON.stringify({ lifecycleReportFixtureCleanup: "complete" }));
}
