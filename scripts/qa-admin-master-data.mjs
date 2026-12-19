import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";

import nextEnv from "@next/env";
import { chromium, expect } from "@playwright/test";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());
const baseUrl = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3102";
const databaseUrl = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(["127.0.0.1", "localhost"].includes(new URL(baseUrl).hostname), "LOCALHOST_ONLY");
assert.ok(
  ["127.0.0.1", "localhost"].includes(databaseUrl.hostname)
    && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(databaseUrl.pathname),
  "TEST_DATABASE_REQUIRED",
);
databaseUrl.searchParams.delete("ssl-mode");
const db = await mysql.createConnection(databaseUrl.toString());
const token = randomBytes(5).toString("hex");
const fixture = { adminId: null, departmentId: null, teacherId: null, teacherProfileId: null, termId: null, yearId: null };
let originalSettings = null;
let originalSchool = null;
let originalCalendarDay = null;
const calendarDate = "2026-11-19";
const executiveUsername = `qa_master_executive_${token}`;
let browser;

function sessionCookie(userId) {
  const issuedAt = Date.now();
  const payload = Buffer.from(JSON.stringify({
    accountType: "staff",
    expiresAt: issuedAt + 8 * 60 * 60 * 1_000,
    issuedAt,
    remember: false,
    sessionVersion: 0,
    userId,
  })).toString("base64url");
  return `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}`;
}

try {
  const [admin] = await db.execute(
    "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Master Admin','admin')",
    [`qa_master_admin_${token}`, `disabled-${token}`],
  );
  fixture.adminId = Number(admin.insertId);
  const [teacher] = await db.execute(
    "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Master Teacher','teacher')",
    [`qa_master_teacher_${token}`, `disabled-${token}`],
  );
  fixture.teacherId = Number(teacher.insertId);

  browser = await chromium.launch();
  const teacherContext = await browser.newContext();
  await teacherContext.addCookies([{ name: "ncss_session", url: baseUrl, value: sessionCookie(fixture.teacherId) }]);
  const teacherPage = await teacherContext.newPage();
  await teacherPage.addLocatorHandler(
    teacherPage.locator('dialog[aria-labelledby="push-permission-title"][open]'),
    async (dialog) => {
      await dialog.getByRole("button", { name: "ไว้ภายหลัง" }).first().click();
    },
  );
  await teacherPage.addLocatorHandler(
    teacherPage.locator('dialog[aria-labelledby="daily-announcements-title"][open]'),
    async (dialog) => {
      await dialog.evaluate((node) => node.close());
    },
  );
  await teacherPage.goto(`${baseUrl}/admin/master-data?tab=departments`, { waitUntil: "load" });
  await expect(teacherPage).toHaveURL(`${baseUrl}/teacher`);
  await teacherPage.goto(`${baseUrl}/admin/settings`, { waitUntil: "load" });
  await expect(teacherPage).toHaveURL(`${baseUrl}/teacher`);
  console.log("MASTER_DATA_TEACHER_DENIED=PASSED");

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: sessionCookie(fixture.adminId) }]);
  const page = await context.newPage();
  await page.addLocatorHandler(
    page.locator('dialog[aria-labelledby="push-permission-title"][open]'),
    async (dialog) => {
      await dialog.getByRole("button", { name: "ไว้ภายหลัง" }).first().click();
    },
  );
  await page.addLocatorHandler(
    page.locator('dialog[aria-labelledby="daily-announcements-title"][open]'),
    async (dialog) => {
      await dialog.evaluate((node) => node.close());
    },
  );
  const errors = [];
  page.on("pageerror", error => errors.push({ url: page.url(), message: error.message }));
  await page.goto(`${baseUrl}/admin/master-data?tab=departments&create=1`, { waitUntil: "load" });
  await expect(page.getByRole("heading", { name: "ข้อมูลหลัก" })).toBeVisible();
  const createForm = page.locator("form").filter({ has: page.locator('[name="nameTh"]') });
  await createForm.locator('[name="code"]').fill(`QAD${token}`);
  await createForm.locator('[name="nameTh"]').fill(`QA หน่วยงาน ${token}`);
  await createForm.locator('[name="sortOrder"]').fill("0");
  await createForm.locator('[name="description"]').fill("ทดสอบการจัดการข้อมูลหลัก");
  await Promise.all([
    page.waitForEvent("load"),
    createForm.getByRole("button", { name: "เพิ่มหน่วยงาน" }).click(),
  ]);
  await expect(page.getByText("บันทึกข้อมูลเรียบร้อย")).toBeVisible();
  await expect(page.getByRole("link", { name: `แก้ไขหน่วยงาน QA หน่วยงาน ${token}` })).toBeVisible();
  const [[created]] = await db.query("SELECT id FROM staff_departments WHERE code=?", [`QAD${token}`]);
  fixture.departmentId = Number(created.id);
  console.log("MASTER_DATA_DEPARTMENT_CREATE=PASSED");

  await page.goto(`${baseUrl}/admin/master-data?tab=departments&edit=${fixture.departmentId}`, { waitUntil: "load" });
  const editForm = page.locator("form").filter({ has: page.locator(`[name="id"][value="${fixture.departmentId}"]`) });
  await editForm.locator('[name="nameTh"]').fill(`QA หน่วยงานแก้ไข ${token}`);
  await editForm.locator('[name="isActive"]').uncheck();
  await Promise.all([
    page.waitForEvent("load"),
    editForm.getByRole("button", { name: "บันทึกการแก้ไข" }).click(),
  ]);
  await expect(page.getByText("บันทึกข้อมูลเรียบร้อย")).toBeVisible();
  await expect(page.getByRole("link", { name: `แก้ไขหน่วยงาน QA หน่วยงานแก้ไข ${token}` })).toBeVisible();
  await expect(page.locator("form").filter({ has: page.locator(`[name="id"][value="${fixture.departmentId}"]`) }).locator('[name="isActive"]')).not.toBeChecked();
  const [[audit]] = await db.query(
    "SELECT COUNT(*) AS count FROM audit_logs WHERE actor_user_id=? AND entity_table='staff_departments' AND entity_id=?",
    [fixture.adminId, fixture.departmentId],
  );
  assert.equal(Number(audit.count), 2);
  console.log("MASTER_DATA_DEPARTMENT_EDIT_AUDIT=PASSED");

  await page.goto(`${baseUrl}/admin/master-data?tab=positions&create=1`, { waitUntil: "load" });
  const positionForm = page.locator("form").filter({ has: page.locator('[name="positionGroup"]') });
  await positionForm.locator('[name="code"]').fill(`QAP${token}`);
  await positionForm.locator('[name="nameTh"]').fill(`QA ตำแหน่ง ${token}`);
  await positionForm.locator('[name="positionGroup"]').selectOption("teacher");
  await positionForm.locator('[name="sortOrder"]').fill("0");
  await Promise.all([
    page.waitForEvent("load"),
    positionForm.getByRole("button", { name: "เพิ่มตำแหน่ง" }).click(),
  ]);
  await expect(page.getByText("บันทึกข้อมูลเรียบร้อย")).toBeVisible();
  await expect(page.getByRole("link", { name: `แก้ไขตำแหน่ง QA ตำแหน่ง ${token}` })).toBeVisible();
  const [[createdPosition]] = await db.query("SELECT id FROM staff_positions WHERE code=?", [`QAP${token}`]);
  const positionId = Number(createdPosition.id);
  const [[staffPrefix]] = await db.query(
    "SELECT id,name_th FROM ref_prefixes WHERE is_active=TRUE AND person_type IN ('staff','all') ORDER BY sort_order,id LIMIT 1",
  );
  assert.ok(staffPrefix, "ACTIVE_STAFF_PREFIX_REQUIRED");
  const [teacherProfile] = await db.execute(
    `INSERT INTO teachers(user_id,prefix_id,prefix,firstname,lastname,position_id,position_name,primary_department_id,employment_type,employment_status)
     VALUES(?,?,?,?,?,?,?,?,?,'ปฏิบัติงาน')`,
    [fixture.teacherId, staffPrefix.id, staffPrefix.name_th, "QA", `Master Teacher ${token}`, positionId, `QA ตำแหน่ง ${token}`, fixture.departmentId, "civil_servant"],
  );
  fixture.teacherProfileId = Number(teacherProfile.insertId);
  await page.goto(`${baseUrl}/admin/master-data?tab=positions&edit=${positionId}`, { waitUntil: "load" });
  const positionEditForm = page.locator("form").filter({ has: page.locator(`[name="id"][value="${positionId}"]`) });
  await positionEditForm.locator('[name="nameTh"]').fill(`QA ตำแหน่งแก้ไข ${token}`);
  await positionEditForm.locator('[name="isActive"]').uncheck();
  await Promise.all([
    page.waitForEvent("load"),
    positionEditForm.getByRole("button", { name: "บันทึกการแก้ไข" }).click(),
  ]);
  await expect(page.getByText("บันทึกข้อมูลเรียบร้อย")).toBeVisible();
  await expect(page.getByRole("link", { name: `แก้ไขตำแหน่ง QA ตำแหน่งแก้ไข ${token}` })).toBeVisible();
  await expect(page.locator("form").filter({ has: page.locator(`[name="id"][value="${positionId}"]`) }).locator('[name="isActive"]')).not.toBeChecked();
  await page.goto(
    `${baseUrl}/admin/data-health?category=${encodeURIComponent("บุคลากร")}&issueType=staff_without_position`,
    { waitUntil: "load" },
  );
  await expect(page.locator("tr").filter({ hasText: `Master Teacher ${token}` })).toHaveCount(0);
  await page.goto(`${baseUrl}/people/staff/${fixture.teacherId}`, { waitUntil: "load" });
  await page.locator("#staff-profile-form").getByRole("button", { name: "แก้ไขข้อมูล" }).click();
  const historicalForm = page.locator("#staff-profile-form form");
  await expect(historicalForm.locator('[name="positionId"]')).toHaveValue(String(positionId));
  await expect(historicalForm.locator('[name="primaryDepartmentId"]')).toHaveValue(String(fixture.departmentId));
  await historicalForm.locator('[name="reason"]').fill("QA คงข้อมูลหลักที่ปิดใช้แล้ว");
  await historicalForm.getByRole("button", { name: "บันทึกแฟ้มบุคลากร" }).click();
  await expect(historicalForm.getByRole("status").filter({ hasText: "บันทึกข้อมูลบุคลากรเรียบร้อยแล้ว" })).toBeVisible();
  const [[preservedProfile]] = await db.query(
    "SELECT position_id,primary_department_id FROM teachers WHERE id=?",
    [fixture.teacherProfileId],
  );
  assert.equal(Number(preservedProfile.position_id), positionId);
  assert.equal(Number(preservedProfile.primary_department_id), fixture.departmentId);
  await teacherPage.goto(`${baseUrl}/account/profile`, { waitUntil: "load" });
  await teacherPage.locator("#profile-form").getByRole("button", { name: "แก้ไขข้อมูล" }).click();
  const selfForm = teacherPage.locator("#profile-form form");
  await expect(selfForm.locator('[name="positionId"]')).toHaveValue(String(positionId));
  await expect(selfForm.locator('[name="primaryDepartmentId"]')).toHaveValue(String(fixture.departmentId));
  await selfForm.getByRole("button", { name: "บันทึกโปรไฟล์ของฉัน" }).click();
  await expect(selfForm.getByRole("status").filter({ hasText: "บันทึกโปรไฟล์ของคุณเรียบร้อยแล้ว" })).toBeVisible();
  console.log("MASTER_DATA_POSITION_CREATE_EDIT=PASSED");

  await page.goto(`${baseUrl}/admin/master-data?tab=work-groups&create=1`, { waitUntil: "load" });
  const groupForm = page.locator("form").filter({ has: page.locator('[name="description"]') });
  await groupForm.locator('[name="code"]').fill(`QAG${token}`);
  await groupForm.locator('[name="nameTh"]').fill(`QA กลุ่มงาน ${token}`);
  await groupForm.locator('[name="sortOrder"]').fill("0");
  await groupForm.locator('[name="description"]').fill("ทดสอบกลุ่มงาน");
  await Promise.all([
    page.waitForEvent("load"),
    groupForm.getByRole("button", { name: "เพิ่มกลุ่มงาน" }).click(),
  ]);
  await expect(page.getByText("บันทึกข้อมูลเรียบร้อย")).toBeVisible();
  await expect(page.getByRole("link", { name: `แก้ไขกลุ่มงาน QA กลุ่มงาน ${token}` })).toBeVisible();
  const [[createdGroup]] = await db.query("SELECT id FROM work_groups WHERE code=?", [`QAG${token}`]);
  const groupId = Number(createdGroup.id);
  await page.goto(`${baseUrl}/admin/master-data?tab=work-groups&edit=${groupId}`, { waitUntil: "load" });
  const groupEditForm = page.locator("form").filter({ has: page.locator(`[name="id"][value="${groupId}"]`) });
  await groupEditForm.locator('[name="nameTh"]').fill(`QA กลุ่มงานแก้ไข ${token}`);
  await groupEditForm.locator('[name="isActive"]').uncheck();
  await Promise.all([
    page.waitForEvent("load"),
    groupEditForm.getByRole("button", { name: "บันทึกการแก้ไข" }).click(),
  ]);
  await expect(page.getByText("บันทึกข้อมูลเรียบร้อย")).toBeVisible();
  await expect(page.getByRole("link", { name: `แก้ไขกลุ่มงาน QA กลุ่มงานแก้ไข ${token}` })).toBeVisible();
  console.log("MASTER_DATA_WORK_GROUP_CREATE_EDIT=PASSED");

  const [settingsBefore] = await db.query(
    `SELECT setting_key,setting_value,updated_by_user_id,
            DATE_FORMAT(updated_at,'%Y-%m-%d %H:%i:%s') AS updated_at
     FROM system_settings
     WHERE setting_key IN ('student_attendance_edit_cutoff','teacher_late_after')`,
  );
  originalSettings = settingsBefore;
  await page.goto(`${baseUrl}/admin/settings`, { waitUntil: "load" });
  const settingsForm = page.locator("form").filter({ has: page.locator('[name="cutoff"]') });
  await settingsForm.locator('[name="cutoff"]').fill("11:37");
  await settingsForm.locator('[name="lateAfter"]').fill("08:17");
  await Promise.all([
    page.waitForEvent("load"),
    settingsForm.getByRole("button", { name: "บันทึกการตั้งค่า" }).click(),
  ]);
  await expect(page.getByText("บันทึกเวลาและกฎการบันทึกเรียบร้อย")).toBeVisible();
  await expect(page.locator("form").filter({ has: page.locator('[name="cutoff"]') }).locator('[name="cutoff"]')).toHaveValue("11:37");
  await expect(page.locator("form").filter({ has: page.locator('[name="lateAfter"]') }).locator('[name="lateAfter"]')).toHaveValue("08:17");
  console.log("ADMIN_ATTENDANCE_SETTINGS_SAVE=PASSED");

  const [[schoolBefore]] = await db.query("SELECT id,school_code,name_th,name_en FROM schools ORDER BY id LIMIT 1");
  assert.ok(schoolBefore, "ISOLATED_TEST_SCHOOL_REQUIRED");
  originalSchool = schoolBefore;
  const schoolForm = page.locator("form").filter({ has: page.locator('[name="schoolCode"]') });
  await schoolForm.locator('[name="schoolCode"]').fill(`QASCH${token}`);
  await schoolForm.locator('[name="nameTh"]').fill(`โรงเรียนทดสอบ ${token}`);
  await schoolForm.locator('[name="nameEn"]').fill(`QA School ${token}`);
  await Promise.all([
    page.waitForEvent("load"),
    schoolForm.getByRole("button", { name: "บันทึกข้อมูลโรงเรียน" }).click(),
  ]);
  await expect(page.getByText("บันทึกข้อมูลโรงเรียนเรียบร้อย")).toBeVisible();
  await expect(page.locator("form").filter({ has: page.locator('[name="schoolCode"]') }).locator('[name="nameTh"]')).toHaveValue(`โรงเรียนทดสอบ ${token}`);
  console.log("ADMIN_SCHOOL_PROFILE_SAVE=PASSED");

  const [calendarBefore] = await db.query(
    "SELECT day_type,title,created_by_user_id FROM school_calendar WHERE calendar_date=?",
    [calendarDate],
  );
  originalCalendarDay = calendarBefore[0] ?? null;
  assert.equal(originalCalendarDay, null, "QA_CALENDAR_DATE_MUST_BE_UNUSED");
  const calendarForm = page.locator("form").filter({ has: page.locator('[name="dayType"]') });
  await calendarForm.locator('[name="date"]').fill("19/11/2569");
  await calendarForm.locator('[name="dayType"]').selectOption("holiday");
  await calendarForm.locator('[name="title"]').fill(`QA วันหยุด ${token}`);
  await Promise.all([
    page.waitForEvent("load"),
    calendarForm.getByRole("button", { name: "บันทึกปฏิทิน" }).click(),
  ]);
  await expect(page.getByText("บันทึกวันในปฏิทินเรียบร้อย")).toBeVisible();
  const [[calendarSaved]] = await db.query(
    "SELECT day_type,title,created_by_user_id FROM school_calendar WHERE calendar_date=?",
    [calendarDate],
  );
  assert.equal(calendarSaved.day_type, "holiday");
  assert.equal(calendarSaved.title, `QA วันหยุด ${token}`);
  assert.equal(Number(calendarSaved.created_by_user_id), fixture.adminId);
  console.log("ADMIN_CALENDAR_DAY_SAVE=PASSED");

  const executiveForm = page.locator("form").filter({ has: page.locator('[name="username"]') });
  await executiveForm.locator('[name="username"]').fill(executiveUsername);
  await executiveForm.locator('[name="prefix"]').fill("นางสาว");
  await executiveForm.locator('[name="firstname"]').fill("QA");
  await executiveForm.locator('[name="lastname"]').fill(`Executive ${token}`);
  await executiveForm.locator('[name="password"]').fill(`Qa-${token}-2026!`);
  await Promise.all([
    page.waitForEvent("load"),
    executiveForm.getByRole("button", { name: "สร้างบัญชี" }).click(),
  ]);
  await expect(page.getByText("สร้างบัญชีผู้บริหารเรียบร้อย")).toBeVisible();
  const [[executiveSaved]] = await db.query(
    "SELECT id,role,password_hash FROM users WHERE username=? AND deleted_at IS NULL",
    [executiveUsername],
  );
  assert.equal(executiveSaved.role, "executive");
  assert.notEqual(executiveSaved.password_hash, `Qa-${token}-2026!`);
  const executiveContext = await browser.newContext();
  await executiveContext.addCookies([{ name: "ncss_session", url: baseUrl, value: sessionCookie(Number(executiveSaved.id)) }]);
  const executivePage = await executiveContext.newPage();
  await executivePage.addLocatorHandler(
    executivePage.locator('dialog[aria-labelledby="push-permission-title"][open]'),
    async (dialog) => {
      await dialog.getByRole("button", { name: "ไว้ภายหลัง" }).first().click();
    },
  );
  await executivePage.addLocatorHandler(
    executivePage.locator('dialog[aria-labelledby="daily-announcements-title"][open]'),
    async (dialog) => {
      await dialog.evaluate((node) => node.close());
    },
  );
  await executivePage.goto(`${baseUrl}/executive`, { waitUntil: "load" });
  await expect(executivePage).toHaveURL(`${baseUrl}/executive`);
  await executivePage.goto(`${baseUrl}/admin/settings`, { waitUntil: "load" });
  await expect(executivePage).toHaveURL(`${baseUrl}/executive`);
  console.log("ADMIN_EXECUTIVE_ACCOUNT_CREATE_ROLE=PASSED");

  const [year] = await db.execute(
    "INSERT INTO academic_years(buddhist_year,name,starts_on,ends_on,is_active) VALUES(2599,?,'2056-05-01','2057-03-31',FALSE)",
    [`QA 2599 ${token}`],
  );
  fixture.yearId = Number(year.insertId);
  const [term] = await db.execute(
    "INSERT INTO terms(academic_year_id,term_no,starts_on,ends_on,is_active) VALUES(?,1,'2056-05-01','2056-10-31',FALSE)",
    [fixture.yearId],
  );
  fixture.termId = Number(term.insertId);
  await page.goto(`${baseUrl}/admin/master-data?tab=years&edit=${fixture.yearId}`, { waitUntil: "load" });
  const yearForm = page.locator("form").filter({ has: page.locator(`[name="id"][value="${fixture.yearId}"]`) });
  await yearForm.locator('[name="endsOn"]').fill("30/06/2599");
  await yearForm.getByRole("button", { name: "บันทึกการแก้ไข" }).click();
  await expect(yearForm.getByRole("alert")).toHaveText("ไม่สามารถย่อช่วงปีการศึกษาได้ เพราะมีภาคเรียนอยู่นอกช่วงวันที่ใหม่");
  await page.reload({ waitUntil: "load" });
  await expect(page.locator("form").filter({ has: page.locator(`[name="id"][value="${fixture.yearId}"]`) }).locator('[name="endsOn"]')).toHaveValue("31/03/2600");
  console.log("MASTER_DATA_YEAR_TERM_DEPENDENCY_GUARD=PASSED");

  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  if (originalSchool) {
    await db.execute(
      "UPDATE schools SET school_code=?,name_th=?,name_en=? WHERE id=?",
      [originalSchool.school_code, originalSchool.name_th, originalSchool.name_en, originalSchool.id],
    );
  }
  if (originalSettings) {
    for (const settingKey of ["student_attendance_edit_cutoff", "teacher_late_after"]) {
      const prior = originalSettings.find(row => row.setting_key === settingKey);
      if (prior) {
        await db.execute(
          "UPDATE system_settings SET setting_value=?,updated_by_user_id=?,updated_at=? WHERE setting_key=?",
          [prior.setting_value, prior.updated_by_user_id, prior.updated_at, settingKey],
        );
      } else {
        await db.execute(
          "DELETE FROM system_settings WHERE setting_key=? AND updated_by_user_id=?",
          [settingKey, fixture.adminId],
        );
      }
    }
  }
  if (originalCalendarDay === null) {
    await db.execute(
      "DELETE FROM school_calendar WHERE calendar_date=? AND title=? AND created_by_user_id=?",
      [calendarDate, `QA วันหยุด ${token}`, fixture.adminId],
    );
  }
  await db.execute("DELETE FROM users WHERE username=?", [executiveUsername]);
  if (fixture.adminId) await db.execute("DELETE FROM audit_logs WHERE actor_user_id=?", [fixture.adminId]);
  if (fixture.teacherId) await db.execute("DELETE FROM audit_logs WHERE actor_user_id=?", [fixture.teacherId]);
  if (fixture.termId) await db.execute("DELETE FROM terms WHERE id=? AND academic_year_id=?", [fixture.termId, fixture.yearId]);
  if (fixture.yearId) await db.execute("DELETE FROM academic_years WHERE id=? AND buddhist_year=2599", [fixture.yearId]);
  if (fixture.teacherProfileId) await db.execute("DELETE FROM teachers WHERE id=?", [fixture.teacherProfileId]);
  await db.execute("DELETE FROM staff_positions WHERE code=?", [`QAP${token}`]);
  await db.execute("DELETE FROM work_groups WHERE code=?", [`QAG${token}`]);
  await db.execute("DELETE FROM staff_departments WHERE code=?", [`QAD${token}`]);
  if (fixture.teacherId) await db.execute("DELETE FROM users WHERE id=?", [fixture.teacherId]);
  if (fixture.adminId) await db.execute("DELETE FROM users WHERE id=?", [fixture.adminId]);
  await db.end();
  console.log("MASTER_DATA_FIXTURE_CLEANUP=COMPLETE");
}
