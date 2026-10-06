import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import nextEnv from "@next/env";
import { chromium, expect } from "@playwright/test";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());
const baseUrl = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3102";
const url = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(["localhost", "127.0.0.1"].includes(new URL(baseUrl).hostname), "LOCALHOST_ONLY");
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname)
  && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(url.pathname), "TEST_DATABASE_REQUIRED");
url.searchParams.delete("ssl-mode");
const db = await mysql.createConnection(url.toString());
const token = randomBytes(5).toString("hex");
const userIds = [];
const roomIds = [];
const studentIds = [];
const studentAccountIds = [];
let browser;
try {
  const [[year]] = await db.query("SELECT id FROM academic_years WHERE is_active=TRUE");
  const [[term]] = await db.query("SELECT id FROM terms WHERE academic_year_id=? AND is_active=TRUE", [year.id]);
  for (const role of ["admin", "teacher", "trainee", "executive"]) {
    const [user] = await db.execute("INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Student Care',?)", [`qa_care_${role}_${token}`, `disabled-${token}`, role]);
    userIds.push(user.insertId);
    if (["teacher", "trainee"].includes(role)) await db.execute("INSERT INTO teachers(user_id,employee_code,prefix,firstname,lastname,position_name,employment_status,training_starts_on,training_ends_on) VALUES(?,?,'นาย','QA','Care','ครู','ปฏิบัติงาน','2026-01-01','2027-12-31')", [user.insertId, `QAC${role === "teacher" ? "T" : "R"}${token}`]);
  }
  for (let index = 0; index < 2; index++) {
    const [room] = await db.execute("INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',?,?)", [year.id, 83 + index, `ม.1/${83 + index}`]);
    roomIds.push(room.insertId);
    const [student] = await db.execute("INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code) VALUES(?,'เด็กชาย','นักเรียน','ทดสอบดูแล','ม.1',?,?,'กำลังศึกษา','studying')", [`QAC${index}${token}`, 83 + index, userIds[0]]);
    studentIds.push(student.insertId);
    await db.execute("INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status) VALUES(?,?,?,1,'กำลังศึกษา')", [year.id, student.insertId, room.insertId]);
  }
  await db.execute("INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary) VALUES(?,?,TRUE),(?,?,FALSE)", [roomIds[0], userIds[1], roomIds[0], userIds[2]]);
  const [studentAccount] = await db.execute("INSERT INTO student_accounts(student_id,username,password_hash,force_password_change) VALUES(?,?,?,FALSE)", [studentIds[0], `qa_care_student_${token}`, `disabled-${token}`]);
  studentAccountIds.push(studentAccount.insertId);
  const session = (id, accountType = "staff") => {
    const payload = Buffer.from(JSON.stringify({ accountType, userId: id, sessionVersion: 0, issuedAt: Date.now() })).toString("base64url");
    return `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}`;
  };
  browser = await chromium.launch();
  const viewport = process.env.QA_MOBILE === "1" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const context = await browser.newContext({ viewport });
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(userIds[0]) }]);
  let page = await context.newPage();
  const errors = [];
  const writeRequests = [];
  let phase = "admin-record-open";
  page.on("request", request => {
    if (request.method() === "POST" && request.headers()["next-action"]) writeRequests.push(request);
  });
  page.on("pageerror", error => errors.push(`${phase} @ ${page.url()}: ${error.message}`));
  await page.goto(`${baseUrl}/student-care/students/${studentIds[1]}?view=record`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText(`qa_care_admin_${token}`, { exact: true })).toHaveCount(1);
  const healthForm = page.locator("form").filter({ has: page.locator('[name="weightKg"]') });
  await healthForm.locator('[name="weightKg"]').fill("39.25");
  await healthForm.locator('[name="heightCm"]').fill("153");
  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    healthForm.getByRole("button", { name: "บันทึกสุขภาพ", exact: true }).click(),
  ]);
  const [[saved]] = await db.query("SELECT id,weight_kg,height_cm FROM student_health_records WHERE student_id=? AND term_id=?", [studentIds[1], term.id]);
  assert.equal(saved.weight_kg, "39.25");
  assert.equal(saved.height_cm, "153.00");
  console.log("CARE_HEALTH_COMMITTED=YES");
  await expect(healthForm.getByRole("button", { name: "บันทึกสุขภาพ", exact: true })).toBeEnabled({ timeout: 15000 });
  const visitForm = page.locator("form").filter({ has: page.locator('[name="familyNote"]') });
  await visitForm.locator('[name="familyNote"]').fill(`QA visit ${token}`);
  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    visitForm.getByRole("button", { name: "บันทึกเยี่ยมบ้าน", exact: true }).click(),
  ]);
  const [[visit]] = await db.query("SELECT family_note FROM home_visit_records WHERE student_id=?", [studentIds[1]]);
  assert.equal(visit.family_note, `QA visit ${token}`);
  console.log("CARE_HOME_VISIT_COMMITTED=YES");
  await expect(visitForm.getByRole("button", { name: "บันทึกเยี่ยมบ้าน", exact: true })).toBeEnabled({ timeout: 15000 });
  const caseForm = page.locator("form").filter({ has: page.locator('[name="caseType"]') });
  await caseForm.locator('[name="caseType"]').fill("การเรียน");
  await caseForm.locator('[name="title"]').fill(`QA support ${token}`);
  await caseForm.locator('[name="detail"]').fill(`QA detail ${token}`);
  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    caseForm.getByRole("button", { name: "เปิดเคส", exact: true }).click(),
  ]);
  const [[support]] = await db.query("SELECT id,title,status FROM student_support_cases WHERE student_id=?", [studentIds[1]]);
  assert.equal(support.title, `QA support ${token}`);
  assert.equal(support.status, "open");
  console.log("CARE_SUPPORT_CASE_COMMITTED=YES");
  await expect(caseForm.getByRole("button", { name: "เปิดเคส", exact: true })).toBeEnabled({ timeout: 15000 });
  await page.getByRole("link", { name: "ประวัติการดูแล", exact: true }).click();
  await expect(page.getByRole("heading", { name: `QA support ${token}`, exact: true })).toBeVisible();
  const statusForm = page.locator("form").filter({ has: page.locator(`[name="caseId"][value="${support.id}"]`) });
  await statusForm.locator('[name="status"]').selectOption("resolved");
  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    statusForm.getByRole("button", { name: "บันทึกสถานะ", exact: true }).click(),
  ]);
  const [[resolved]] = await db.query("SELECT status,closed_at FROM student_support_cases WHERE id=?", [support.id]);
  assert.equal(resolved.status, "resolved");
  assert.ok(resolved.closed_at);
  console.log("CARE_CASE_STATUS_COMMITTED=YES");
  await expect(statusForm.getByRole("button", { name: "บันทึกสถานะ", exact: true })).toBeEnabled({ timeout: 15000 });
  await expect(page.locator("article span").filter({ hasText: /^ช่วยเหลือแล้ว$/ })).toBeVisible();
  assert.equal(writeRequests.length, 4);
  phase = "admin-health-edit";
  await page.goto(`${baseUrl}/admin/student-care/health/${saved.id}`, { waitUntil: "domcontentloaded" });
  const adminEditForm = page.locator("form").filter({ has: page.locator('[name="editReason"]') });
  await adminEditForm.locator('[name="weightKg"]').fill("40.25");
  await adminEditForm.locator('[name="editReason"]').fill("QA verify admin edit");
  await Promise.all([
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    adminEditForm.getByRole("button", { name: "บันทึกการแก้ไข", exact: true }).click(),
  ]);
  const [[adminEdited]] = await db.query("SELECT weight_kg FROM student_health_records WHERE id=?", [saved.id]);
  assert.equal(adminEdited.weight_kg, "40.25");
  console.log("CARE_ADMIN_EDIT_COMMITTED=YES");
  await expect(adminEditForm.getByRole("button", { name: "บันทึกการแก้ไข", exact: true })).toBeEnabled({ timeout: 15000 });
  const deleteForm = page.locator("form").filter({ has: page.locator('[name="deleteReason"]') });
  await deleteForm.locator('[name="deleteReason"]').fill("QA verify soft delete");
  page.once("dialog", dialog => dialog.accept());
  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    deleteForm.getByRole("button", { name: "ลบรายการ", exact: true }).click(),
  ]);
  const [[deleted]] = await db.query("SELECT deleted_at,deleted_by_user_id,delete_reason FROM student_health_records WHERE id=?", [saved.id]);
  assert.ok(deleted.deleted_at);
  assert.equal(Number(deleted.deleted_by_user_id), Number(userIds[0]));
  assert.equal(deleted.delete_reason, "QA verify soft delete");
  await expect(page.getByRole("heading", { name: "รายการนี้อยู่ในถังขยะ", exact: true })).toBeVisible();
  console.log("CARE_ADMIN_SOFT_DELETE=PASSED");

  const restoreForm = page.locator("form").filter({ has: page.locator('[name="restoreReason"]') });
  await restoreForm.locator('[name="restoreReason"]').fill("QA verify restore");
  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    restoreForm.getByRole("button", { name: "กู้คืนรายการ", exact: true }).click(),
  ]);
  const [[restored]] = await db.query("SELECT deleted_at,deleted_by_user_id,delete_reason FROM student_health_records WHERE id=?", [saved.id]);
  assert.equal(restored.deleted_at, null);
  assert.equal(restored.deleted_by_user_id, null);
  assert.equal(restored.delete_reason, null);
  await expect(page.getByRole("heading", { name: "แก้ไขข้อมูล", exact: true })).toBeVisible();
  const [adminAudits] = await db.query("SELECT action FROM audit_logs WHERE actor_user_id=? AND entity_id=? AND entity_table='student_health_records' ORDER BY id", [userIds[0], saved.id]);
  assert.equal(adminAudits.filter(row => row.action === "admin_update_student_health").length, 1);
  assert.equal(adminAudits.filter(row => row.action === "admin_delete_student_care_health").length, 1);
  assert.equal(adminAudits.filter(row => row.action === "admin_restore_student_care_health").length, 1);
  console.log("CARE_ADMIN_RESTORE_AND_AUDIT=PASSED");
  for (const actorIndex of [1, 2, 3]) {
    phase = `read-only-actor-${actorIndex}`;
    await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(userIds[actorIndex]) }]);
    await page.goto(`${baseUrl}/student-care/students/${studentIds[1]}?view=record`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: `QA support ${token}`, exact: true })).toBeVisible();
    await expect(page.locator('form [name="weightKg"]')).toHaveCount(0);
    await expect(page.getByRole("link", { name: "เพิ่มบันทึก", exact: true })).toHaveCount(0);
    for (const request of writeRequests) {
      const headers = request.headers();
      const response = await context.request.post(request.url(), {
        data: request.postDataBuffer(),
        headers: { "content-type": headers["content-type"], "next-action": headers["next-action"], origin: baseUrl },
        maxRedirects: 0,
      });
      assert.ok(response.status() >= 400 || response.headers()["x-action-redirect"], "UNAUTHORIZED_CARE_WRITE_MUST_FAIL");
    }
    const [[audit]] = await db.query("SELECT COUNT(*) count FROM audit_logs WHERE actor_user_id=?", [userIds[actorIndex]]);
    assert.equal(Number(audit.count), 0, "DENIED_WRITES_MUST_NOT_CREATE_AUDIT");
    const [[unchanged]] = await db.query("SELECT status FROM student_support_cases WHERE id=?", [support.id]);
    assert.equal(unchanged.status, "resolved");
    console.log(`CARE_READ_ONLY_AND_SERVER_WRITE_GUARD=actor_${actorIndex}`);
  }
  phase = "teacher-advisee-write";
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(userIds[1]) }]);
  await page.goto(`${baseUrl}/student-care/students/${studentIds[0]}?view=record`, { waitUntil: "domcontentloaded" });
  const teacherHealthForm = page.locator("form").filter({ has: page.locator('[name="weightKg"]') });
  await expect(teacherHealthForm).toBeVisible();
  await teacherHealthForm.locator('[name="weightKg"]').fill("41.50");
  await teacherHealthForm.locator('[name="heightCm"]').fill("154");
  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    teacherHealthForm.getByRole("button", { name: "บันทึกสุขภาพ", exact: true }).click(),
  ]);
  const [[teacherHealth]] = await db.query("SELECT weight_kg,height_cm FROM student_health_records WHERE student_id=? AND term_id=?", [studentIds[0], term.id]);
  assert.equal(teacherHealth.weight_kg, "41.50");
  assert.equal(teacherHealth.height_cm, "154.00");
  console.log("CARE_TEACHER_ADVISEE_WRITE=PASSED");

  phase = "trainee-advisee-write";
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(userIds[2]) }]);
  await page.goto(`${baseUrl}/student-care/students/${studentIds[0]}?view=record`, { waitUntil: "domcontentloaded" });
  const traineeVisitForm = page.locator("form").filter({ has: page.locator('[name="familyNote"]') });
  await expect(traineeVisitForm).toBeVisible();
  await traineeVisitForm.locator('[name="familyNote"]').fill(`QA trainee visit ${token}`);
  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    traineeVisitForm.getByRole("button", { name: "บันทึกเยี่ยมบ้าน", exact: true }).click(),
  ]);
  const [[traineeVisit]] = await db.query("SELECT visitor_user_id,family_note FROM home_visit_records WHERE student_id=?", [studentIds[0]]);
  assert.equal(Number(traineeVisit.visitor_user_id), Number(userIds[2]));
  assert.equal(traineeVisit.family_note, `QA trainee visit ${token}`);
  console.log("CARE_TRAINEE_ADVISEE_WRITE=PASSED");
  phase = "student-route-guard";
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(studentAccountIds[0], "student") }]);
  await page.close();
  page = await context.newPage();
  page.on("pageerror", error => errors.push(`${phase} @ ${page.url()}: ${error.message}`));
  await page.goto(`${baseUrl}/student-care/students/${studentIds[0]}`, { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(`${baseUrl}/student`);
  for (const request of writeRequests) {
    const headers = request.headers();
    const response = await context.request.post(request.url(), {
      data: request.postDataBuffer(),
      headers: { "content-type": headers["content-type"], "next-action": headers["next-action"], origin: baseUrl },
      maxRedirects: 0,
    });
    assert.ok(response.headers()["x-action-redirect"], "STUDENT_CARE_WRITE_MUST_REDIRECT_STUDENT");
  }
  const [[studentGuardHealth]] = await db.query("SELECT weight_kg FROM student_health_records WHERE student_id=? AND term_id=?", [studentIds[0], term.id]);
  assert.equal(studentGuardHealth.weight_kg, "41.50");
  console.log("CARE_STUDENT_ROUTE_AND_SERVER_WRITE_GUARD=PASSED");
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ viewport, adminHealth: "passed" }));
} finally {
  await browser?.close();
  for (const id of studentIds) {
    await db.execute("DELETE FROM student_accounts WHERE student_id=?", [id]);
    for (const table of ["student_health_records", "home_visit_records", "student_support_cases", "student_enrollments"]) await db.execute(`DELETE FROM ${table} WHERE student_id=?`, [id]);
    await db.execute("DELETE FROM students WHERE id=?", [id]);
  }
  for (const id of roomIds) {
    await db.execute("DELETE FROM classroom_advisors WHERE classroom_id=?", [id]);
    await db.execute("DELETE FROM classrooms WHERE id=?", [id]);
  }
  for (const id of userIds) {
    await db.execute("DELETE FROM audit_logs WHERE actor_user_id=?", [id]);
    await db.execute("DELETE FROM teachers WHERE user_id=?", [id]);
    await db.execute("DELETE FROM users WHERE id=?", [id]);
  }
  await db.end();
  console.log("STUDENT_CARE_FIXTURE_CLEANUP=COMPLETE");
}
