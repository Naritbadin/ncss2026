import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import nextEnv from "@next/env";
import { chromium, expect } from "@playwright/test";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());
const baseUrl = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3102";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(baseUrl).hostname), "LOCALHOST_ONLY");
const url = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname)
  && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(url.pathname), "TEST_DATABASE_REQUIRED");
url.searchParams.delete("ssl-mode");
const db = await mysql.createConnection({ uri: url.toString(), namedPlaceholders: true });
const fixture = { userIds: [], studentId: null, roomIds: [] };
let browser;
function cookie(accountType, userId, sessionVersion) {
  const payload = Buffer.from(JSON.stringify({ accountType, userId, sessionVersion, issuedAt: Date.now() })).toString("base64url");
  return { name: "ncss_session", url: baseUrl, value: `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}` };
}
function cookieHeader(accountType, userId, sessionVersion) {
  const session = cookie(accountType, userId, sessionVersion);
  return `${session.name}=${session.value}`;
}
try {
  const token = randomBytes(5).toString("hex");
  const [[year]] = await db.query("SELECT id,DATE_FORMAT(starts_on,'%Y-%m-%d') starts_on FROM academic_years WHERE is_active=TRUE LIMIT 1");
  assert.ok(year, "TEST_ACTIVE_YEAR_REQUIRED");
  const [admin] = await db.execute("INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Lifecycle','admin')", [`qa_lifecycle_${token}`, `disabled-${token}`]);
  fixture.userIds.push(admin.insertId);
  for (const room of [85, 86]) {
    const [result] = await db.execute("INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',?,?)", [year.id, room, `ม.1/${room}`]);
    fixture.roomIds.push(result.insertId);
  }
  const [student] = await db.execute("INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code) VALUES(?,'เด็กชาย','นักเรียน','ทดสอบสถานะ','',0,?,'จำหน่าย','suspended')", [`QLS${token}`, admin.insertId]);
  fixture.studentId = student.insertId;
  await db.execute("INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status,enrolled_at,exited_at) VALUES(?,?,?,1,'พักการเรียน',?,DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR)-INTERVAL 1 DAY)", [year.id, student.insertId, fixture.roomIds[0], year.starts_on]);
  const [account] = await db.execute("INSERT INTO student_accounts(student_id,username,password_hash,locked_at) VALUES(?,?,?,NOW())", [student.insertId, `qa_student_${token}`, `disabled-${token}`]);
  browser = await chromium.launch();
  const viewport = process.env.QA_MOBILE === "1" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const context = await browser.newContext({ viewport });
  const [[actor]] = await db.query("SELECT session_version FROM users WHERE id=?", [admin.insertId]);
  await context.addCookies([cookie("staff", admin.insertId, Number(actor.session_version))]);
  const page = await context.newPage();
  const browserErrors = [];
  page.on("pageerror", error => browserErrors.push(error.message));
  await page.goto(`${baseUrl}/admin/lifecycle?task=status&target=students&studentQ=QLS${token}`, { waitUntil: "domcontentloaded" });
  const form = page.locator("form").filter({ has: page.locator('select[name="studentId"]') });
  async function submit() {
    const [response] = await Promise.all([
      page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
      form.getByRole("button", { name: "ปรับสถานะนักเรียน" }).click(),
    ]);
    await expect(form.getByRole("button", { name: "ปรับสถานะนักเรียน" })).toBeEnabled({ timeout: 30000 });
    return response.request();
  }
  await form.locator('[name="studentId"]').selectOption(String(student.insertId));
  await form.locator('[name="reason"]').fill("QA รับกลับเข้าเรียน");
  await submit();
  await form.getByRole("alert").waitFor();
  assert.equal(await form.getByRole("alert").innerText(), "การรับกลับเข้าเรียนต้องเลือกห้องและระบุเลขที่ใหม่");
  const [[unchanged]] = await db.query("SELECT current_status_code FROM students WHERE id=?", [student.insertId]);
  assert.equal(unchanged.current_status_code, "suspended", "invalid submission must not change student status");
  await expect(form.locator('[name="reason"]')).toHaveValue("QA รับกลับเข้าเรียน");
  await expect(form.locator('[name="studentId"]')).toHaveValue(String(student.insertId));
  await form.locator('[name="classroomId"]').selectOption(String(fixture.roomIds[1]));
  await form.locator('[name="studentNumber"]').fill("2");
  const replay = await submit();
  await expect(form.getByRole("status")).toHaveText("ปรับสถานะนักเรียนเรียบร้อย");
  const [[returned]] = await db.query("SELECT s.current_status_code,s.class_level,s.room,se.classroom_id,se.student_number,se.status,se.exited_at,sa.locked_at,sa.session_version FROM students s JOIN student_enrollments se ON se.student_id=s.id JOIN student_accounts sa ON sa.student_id=s.id WHERE s.id=? AND se.academic_year_id=?", [student.insertId, year.id]);
  assert.equal(returned.current_status_code, "studying");
  assert.equal(Number(returned.classroom_id), fixture.roomIds[1]);
  assert.equal(Number(returned.student_number), 2);
  assert.equal(Number(returned.room), 86);
  assert.equal(returned.status, "กำลังศึกษา");
  assert.equal(returned.exited_at, null);
  assert.equal(returned.locked_at, null);
  assert.equal(Number(returned.session_version), 1);
  const [[archived]] = await db.query("SELECT classroom_id,student_number FROM student_enrollment_history WHERE student_id=? ORDER BY id LIMIT 1", [student.insertId]);
  assert.equal(Number(archived.classroom_id), fixture.roomIds[0]);
  assert.equal(Number(archived.student_number), 1);
  await expect(form.locator('[name="reason"]')).toHaveValue("");
  for (const [date, message] of [
    ["01/01/2543", "วันที่จบหรือจำหน่ายต้องไม่ก่อนวันเริ่มเรียนในห้องนี้ และไม่เกินวันนี้"],
    ["01/01/2700", "วันที่จบหรือจำหน่ายต้องไม่ก่อนวันเริ่มเรียนในห้องนี้ และไม่เกินวันนี้"],
    ["31/02/2569", "วันที่ไม่ถูกต้อง กรุณากรอกเป็น วว/ดด/พ.ศ. และตรวจสอบว่าเป็นวันที่ที่มีอยู่จริง"],
  ]) {
    await form.locator('[name="studentId"]').selectOption(String(student.insertId));
    await form.locator('[name="statusCode"]').selectOption("suspended");
    await form.locator('[name="graduationDate"]').fill(date);
    await form.locator('[name="reason"]').fill("QA วันที่จำหน่ายไม่ถูกต้อง");
    await submit();
    await expect(form.getByRole("alert")).toHaveText(message);
    const [[notClosed]] = await db.query("SELECT s.current_status_code,se.status,se.exited_at,sa.locked_at,sa.session_version FROM students s JOIN student_enrollments se ON se.student_id=s.id JOIN student_accounts sa ON sa.student_id=s.id WHERE s.id=? AND se.academic_year_id=?", [student.insertId, year.id]);
    assert.equal(notClosed.current_status_code, "studying");
    assert.equal(notClosed.status, "กำลังศึกษา");
    assert.equal(notClosed.exited_at, null);
    assert.equal(notClosed.locked_at, null);
    assert.equal(Number(notClosed.session_version), 1, "invalid dates must roll back account and enrollment changes");
  }
  await form.locator('[name="graduationDate"]').fill("");
  let portal = await context.request.get(`${baseUrl}/student/attendance`, { headers: { cookie: cookieHeader("student", account.insertId, 0) }, maxRedirects: 0, timeout: 10000 });
  assert.equal(portal.headers().location, "/login", "old student sessions are invalidated on return");
  portal = await context.request.get(`${baseUrl}/student/attendance`, { headers: { cookie: cookieHeader("student", account.insertId, 1) }, maxRedirects: 0, timeout: 10000 });
  assert.equal(portal.status(), 200, "returned students can enter with a fresh session");
  const [teacher] = await db.execute("INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Denied','teacher')", [`qa_lifecycle_teacher_${token}`, `disabled-${token}`]);
  fixture.userIds.push(teacher.insertId);
  const deniedResponse = await context.request.post(replay.url(), { data: replay.postDataBuffer(), headers: { cookie: cookieHeader("staff", teacher.insertId, 0), "content-type": replay.headers()["content-type"], "next-action": replay.headers()["next-action"], origin: baseUrl }, maxRedirects: 0, timeout: 10000 });
  assert.ok(deniedResponse.headers()["x-action-redirect"]?.startsWith("/teacher") || deniedResponse.headers().location === "/teacher", "a direct server-action request by a teacher is rejected");
  const [[afterDenied]] = await db.query("SELECT session_version FROM student_accounts WHERE id=?", [account.insertId]);
  assert.equal(Number(afterDenied.session_version), 1, "denied actions do not mutate the account");
  const passed = [];
  let sessionVersion = 1;
  for (const status of ["suspended", "transferred", "dropped_out", "graduated"]) {
    await form.locator('[name="studentId"]').selectOption(String(student.insertId));
    await form.locator('[name="statusCode"]').selectOption(status);
    await form.locator('[name="reason"]').fill(`QA ${status}`);
    await submit();
    const [[closed]] = await db.query("SELECT s.current_status_code,s.room,se.status,se.exited_at,sa.locked_at,sa.session_version FROM students s JOIN student_enrollments se ON se.student_id=s.id JOIN student_accounts sa ON sa.student_id=s.id WHERE s.id=? AND se.academic_year_id=?", [student.insertId, year.id]);
    sessionVersion++;
    assert.equal(closed.current_status_code, status);
    assert.equal(closed.status, { suspended: "พักการเรียน", transferred: "ย้ายออก", dropped_out: "ออกกลางคัน", graduated: "สำเร็จการศึกษา" }[status]);
    assert.equal(Number(closed.room), 0);
    assert.ok(closed.exited_at);
    assert.ok(closed.locked_at);
    assert.equal(Number(closed.session_version), sessionVersion);
    portal = await context.request.get(`${baseUrl}/student/attendance`, { headers: { cookie: cookieHeader("student", account.insertId, sessionVersion) }, maxRedirects: 0, timeout: 10000 });
    assert.equal(portal.headers().location, "/login", "inactive students cannot enter even with a fresh signed session");
    await form.locator('[name="studentId"]').selectOption(String(student.insertId));
    await form.locator('[name="statusCode"]').selectOption("studying");
    await form.locator('[name="classroomId"]').selectOption(String(fixture.roomIds[1]));
    await form.locator('[name="studentNumber"]').fill("2");
    await form.locator('[name="reason"]').fill(`QA return from ${status}`);
    await submit();
    sessionVersion++;
    const [[ready]] = await db.query("SELECT locked_at,session_version FROM student_accounts WHERE id=?", [account.insertId]);
    assert.equal(ready.locked_at, null);
    assert.equal(Number(ready.session_version), sessionVersion);
    passed.push(status);
    console.log(JSON.stringify({ closedAndReturned: status }));
  }
  const [[history]] = await db.query("SELECT COUNT(*) count FROM student_status_history WHERE student_id=?", [student.insertId]);
  assert.equal(Number(history.count), 9, "each status transition is recorded once");
  assert.deepEqual(browserErrors, [], "lifecycle must not cause browser runtime errors");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "lifecycle page must not overflow the viewport");
  console.log(JSON.stringify({ viewport, missingReentryPlacement: "passed", preservedValues: "passed", returnPlacement: "passed", deniedTeacherAction: "passed", studentPortal: "passed", invalidExitDates: 3, closedStatuses: passed, statusHistory: 9 }));
} finally {
  if (fixture.studentId) {
    await db.query("DELETE FROM audit_logs WHERE entity_table='students' AND entity_id=? AND actor_user_id IN (?)", [fixture.studentId, fixture.userIds]);
    await db.execute("DELETE FROM student_status_history WHERE student_id=?", [fixture.studentId]);
    await db.execute("DELETE FROM student_accounts WHERE student_id=?", [fixture.studentId]);
    await db.execute("DELETE FROM student_enrollment_history WHERE student_id=?", [fixture.studentId]);
    await db.execute("DELETE FROM student_enrollments WHERE student_id=?", [fixture.studentId]);
    await db.execute("DELETE FROM students WHERE id=?", [fixture.studentId]);
  }
  for (const id of fixture.roomIds) await db.execute("DELETE FROM classrooms WHERE id=?", [id]);
  for (const id of fixture.userIds) await db.execute("DELETE FROM users WHERE id=?", [id]);
  await db.end();
  console.log("LIFECYCLE_FORM_FIXTURE_CLEANUP=COMPLETE");
  await browser?.close();
}
