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
const fixture = { userId: null, teacherId: null, roomId: null, studentIds: [], codes: [] };
let browser;
try {
  const token = randomBytes(5).toString("hex");
  const [[year]] = await db.query("SELECT id,DATE_FORMAT(starts_on,'%Y-%m-%d') starts_on FROM academic_years WHERE is_active=TRUE LIMIT 1");
  assert.ok(year, "TEST_ACTIVE_YEAR_REQUIRED");
  const [admin] = await db.execute("INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Admission','admin')", [`qa_admission_${token}`, `disabled-${token}`]);
  fixture.userId = admin.insertId;
  const [room] = await db.execute("INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',89,'ม.1/89')", [year.id]);
  fixture.roomId = room.insertId;
  const oldCode = `QAO${token}`;
  const newCode = `QAN${token}`;
  const citizenId = `9${(BigInt(`0x${randomBytes(6).toString("hex")}`) % 1000000000000n).toString().padStart(12, "0")}`;
  fixture.codes.push(oldCode, newCode);
  const [former] = await db.execute("INSERT INTO students(student_code,citizen_id,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code) VALUES(?,?,'เด็กชาย','นักเรียน','ย้ายออก','',0,?,'จำหน่าย','transferred')", [oldCode, citizenId, admin.insertId]);
  fixture.studentIds.push(former.insertId);
  await db.execute("INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status,enrolled_at,exited_at) VALUES(?,?,?,1,'ย้ายออก',?,DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR)-INTERVAL 1 DAY)", [year.id, former.insertId, room.insertId, year.starts_on]);
  const [[prefix]] = await db.query("SELECT id FROM ref_prefixes WHERE is_active=TRUE AND person_type IN('student','both') LIMIT 1");
  assert.ok(prefix, "TEST_STUDENT_PREFIX_REQUIRED");
  const [[actor]] = await db.query("SELECT session_version FROM users WHERE id=?", [admin.insertId]);
  const payload = Buffer.from(JSON.stringify({ accountType: "staff", userId: admin.insertId, sessionVersion: Number(actor.session_version), issuedAt: Date.now() })).toString("base64url");
  browser = await chromium.launch();
  const viewport = process.env.QA_MOBILE === "1" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const context = await browser.newContext({ viewport });
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}` }]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${baseUrl}/admin/lifecycle?task=admit`, { waitUntil: "domcontentloaded" });
  const form = page.locator("form").filter({ has: page.locator('[name="studentCode"]') });
  async function submit() {
    const [response] = await Promise.all([
      page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
      form.getByRole("button", { name: "บันทึกรับเข้า" }).click(),
    ]);
    await expect(form.getByRole("button", { name: "บันทึกรับเข้า" })).toBeEnabled({ timeout: 30000 });
    return response.request();
  }
  await form.locator('[name="studentCode"]').fill(newCode);
  await form.locator('[name="prefixId"]').selectOption(String(prefix.id));
  await form.locator('[name="firstname"]').fill("นักเรียนใหม่");
  await form.locator('[name="lastname"]').fill("ทดสอบรับเข้า");
  await form.locator('[name="classroomId"]').selectOption(String(room.insertId));
  await form.locator('[name="studentNumber"]').fill("1");
  await form.locator('[name="reason"]').fill("QA รับเข้าแทนเลขที่ผู้ย้ายออก");
  const replay = await submit();
  await expect(form.getByRole("status")).toHaveText("รับนักเรียนเข้าเรียบร้อย", { timeout: 30000 });
  const [[saved]] = await db.query("SELECT s.id,s.current_status_code,se.classroom_id,se.student_number,se.status FROM students s JOIN student_enrollments se ON se.student_id=s.id WHERE s.student_code=? AND se.academic_year_id=?", [newCode, year.id]);
  assert.ok(saved, "new students may use a number held only by a former inactive student");
  fixture.studentIds.push(saved.id);
  assert.equal(saved.current_status_code, "studying");
  assert.equal(Number(saved.classroom_id), room.insertId);
  assert.equal(Number(saved.student_number), 1);
  assert.equal(saved.status, "กำลังศึกษา");
  const [[preserved]] = await db.query("SELECT status,student_number FROM student_enrollments WHERE student_id=?", [former.insertId]);
  assert.equal(preserved.status, "ย้ายออก");
  assert.equal(Number(preserved.student_number), 1);

  const blockedCode = `QAB${token}`;
  fixture.codes.push(blockedCode);
  await form.locator('[name="studentCode"]').fill(blockedCode);
  await form.locator('[name="prefixId"]').selectOption(String(prefix.id));
  await form.locator('[name="firstname"]').fill("นักเรียนรอรับเข้า");
  await form.locator('[name="lastname"]').fill("ทดสอบเลขที่ซ้ำ");
  await form.locator('[name="classroomId"]').selectOption(String(room.insertId));
  await form.locator('[name="studentNumber"]').fill("1");
  await form.locator('[name="reason"]').fill("QA ไม่ให้เลขที่ซ้ำกับผู้กำลังศึกษา");
  await submit();
  await expect(form.getByRole("alert")).toHaveText("เลขที่นี้มีนักเรียนคนอื่นใช้แล้ว กรุณาตรวจสอบก่อนบันทึก");
  await expect(form.locator('[name="studentCode"]')).toHaveValue(blockedCode);
  await expect(form.locator('[name="reason"]')).toHaveValue("QA ไม่ให้เลขที่ซ้ำกับผู้กำลังศึกษา");
  const [[blocked]] = await db.query("SELECT COUNT(*) count FROM students WHERE student_code=?", [blockedCode]);
  assert.equal(Number(blocked.count), 0, "duplicate active numbers must not create a partial student");
  await form.locator('[name="studentNumber"]').fill("2");
  await form.locator('[name="admissionDate"]').fill("31/02/2569");
  await submit();
  await expect(form.getByRole("alert")).toHaveText("วันที่ไม่ถูกต้อง กรุณากรอกเป็น วว/ดด/พ.ศ. และตรวจสอบว่าเป็นวันที่ที่มีอยู่จริง");
  await expect(form.locator('[name="studentCode"]')).toHaveValue(blockedCode);
  const [[invalidDate]] = await db.query("SELECT COUNT(*) count FROM students WHERE student_code=?", [blockedCode]);
  assert.equal(Number(invalidDate.count), 0, "invalid admission dates must not create student records");
  await form.locator('[name="admissionDate"]').fill("");
  await form.locator('[name="studentCode"]').fill(newCode);
  await submit();
  await expect(form.getByRole("alert")).toHaveText("รหัสนักเรียน เลขประจำตัวประชาชน หรือเลขที่ในห้องเรียนซ้ำ กรุณาตรวจสอบก่อนบันทึก");
  const [[duplicateCode]] = await db.query("SELECT COUNT(*) count FROM students WHERE student_code=?", [newCode]);
  assert.equal(Number(duplicateCode.count), 1, "duplicate codes must leave the existing student intact");
  const [[originalHistory]] = await db.query("SELECT COUNT(*) count FROM student_status_history WHERE student_id=?", [saved.id]);
  assert.equal(Number(originalHistory.count), 1, "failed admissions must not append status history");
  await form.locator('[name="studentCode"]').fill(blockedCode);
  await form.locator('[name="citizenId"]').fill(citizenId);
  await submit();
  await expect(form.getByRole("alert")).toHaveText("รหัสนักเรียน เลขประจำตัวประชาชน หรือเลขที่ในห้องเรียนซ้ำ กรุณาตรวจสอบก่อนบันทึก");
  const [[duplicateCitizen]] = await db.query("SELECT COUNT(*) count FROM students WHERE student_code=?", [blockedCode]);
  assert.equal(Number(duplicateCitizen.count), 0, "an existing citizen ID must not create another student");
  await form.locator('[name="citizenId"]').fill("");
  const [y, m, d] = year.starts_on.split("-");
  await form.locator('[name="admissionDate"]').fill(`${d}/${m}/${Number(y) + 543}`);
  await submit();
  await expect(form.getByRole("status")).toHaveText("รับนักเรียนเข้าเรียบร้อย", { timeout: 30000 });
  const [[dated]] = await db.query("SELECT DATE_FORMAT(s.admission_date,'%Y-%m-%d') admission_date,DATE_FORMAT(se.enrolled_at,'%Y-%m-%d') enrolled_at FROM students s JOIN student_enrollments se ON se.student_id=s.id WHERE s.student_code=? AND se.academic_year_id=?", [blockedCode, year.id]);
  assert.equal(dated.admission_date, year.starts_on);
  assert.equal(dated.enrolled_at, year.starts_on);
  const [teacher] = await db.execute("INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Admission Denied','teacher')", [`qa_admission_teacher_${token}`, `disabled-${token}`]);
  fixture.teacherId = teacher.insertId;
  const teacherPayload = Buffer.from(JSON.stringify({ accountType: "staff", userId: teacher.insertId, sessionVersion: 0, issuedAt: Date.now() })).toString("base64url");
  const denied = await context.request.post(replay.url(), {
    data: replay.postDataBuffer(),
    headers: { cookie: `ncss_session=${teacherPayload}.${createHmac("sha256", process.env.AUTH_SECRET).update(teacherPayload).digest("hex")}`, "content-type": replay.headers()["content-type"], "next-action": replay.headers()["next-action"], origin: baseUrl },
    maxRedirects: 0, timeout: 10000,
  });
  assert.ok(denied.headers()["x-action-redirect"]?.startsWith("/teacher") || denied.headers().location === "/teacher", "teachers must not invoke admission directly");
  assert.deepEqual(errors, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  console.log(JSON.stringify({ viewport, inactiveNumberReuse: "passed", formerEnrollmentPreserved: "passed", activeNumberCollision: "passed", validationKeepsDraft: "passed", invalidAdmissionDate: "passed", duplicateStudentCode: "passed", duplicateCitizenId: "passed", thaiAdmissionDate: "passed", deniedTeacherAction: "passed" }));
} finally {
  // Discover records created by the real action even if a later UI assertion fails.
  if (fixture.codes.length) {
    const [students] = await db.query("SELECT id FROM students WHERE student_code IN (?) AND advisor_id=?", [fixture.codes, fixture.userId]);
    fixture.studentIds = [...new Set([...fixture.studentIds, ...students.map(row => row.id)])];
  }
  for (const id of fixture.studentIds) {
    await db.execute("DELETE FROM audit_logs WHERE entity_table='students' AND entity_id=? AND actor_user_id=?", [id, fixture.userId]);
    await db.execute("DELETE FROM student_status_history WHERE student_id=?", [id]);
    await db.execute("DELETE FROM student_accounts WHERE student_id=?", [id]);
    await db.execute("DELETE FROM student_enrollment_history WHERE student_id=?", [id]);
    await db.execute("DELETE FROM student_enrollments WHERE student_id=?", [id]);
    await db.execute("DELETE FROM students WHERE id=?", [id]);
  }
  if (fixture.roomId) await db.execute("DELETE FROM classrooms WHERE id=?", [fixture.roomId]);
  if (fixture.userId) await db.execute("DELETE FROM users WHERE id=?", [fixture.userId]);
  if (fixture.teacherId) await db.execute("DELETE FROM users WHERE id=?", [fixture.teacherId]);
  await db.end();
  console.log("ADMISSION_FIXTURE_CLEANUP=COMPLETE");
  await browser?.close();
}
