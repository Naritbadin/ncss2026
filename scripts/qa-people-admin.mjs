import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { chromium } from "@playwright/test";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());

const baseUrl = process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3000";
const parsedBaseUrl = new URL(baseUrl);
if (!["127.0.0.1", "localhost"].includes(parsedBaseUrl.hostname)) {
  throw new Error("QA_LOCAL_ONLY");
}
if (!process.env.AUTH_SECRET) throw new Error("AUTH_SECRET_REQUIRED");

const databaseUrl = new URL(process.env.DATABASE_URL);
if (
  databaseUrl.pathname !== "/ncss2026_dev"
  || !["127.0.0.1", "localhost"].includes(databaseUrl.hostname)
) {
  throw new Error("QA_DEV_TUNNEL_ONLY");
}

const db = await mysql.createConnection(databaseUrl.toString());
const fixtureUserIds = [];
const fixtureClassroomIds = [];
const captureDirectory = resolve("playwright-report/staff-profile-recovery");
if (process.env.QA_CAPTURE === "1") mkdirSync(captureDirectory, { recursive: true });

function sessionCookie(account) {
  const issuedAt = Date.now();
  const payload = Buffer.from(JSON.stringify({
    accountType: "staff",
    expiresAt: issuedAt + (60 * 60 * 1000),
    issuedAt,
    remember: false,
    sessionVersion: Number(account.session_version),
    userId: Number(account.id),
  }), "utf8").toString("base64url");
  const signature = createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex");
  return `${payload}.${signature}`;
}

async function createStaffFixture(label, prefixId, positionId, positionName) {
  const marker = randomBytes(8).toString("hex");
  const [userResult] = await db.execute(
    `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
     VALUES(?,?,'นาย',?,?,'teacher')`,
    [`qa_people_${marker}`, `disabled-${randomBytes(32).toString("hex")}`, "ทดสอบระบบ", label],
  );
  const userId = Number(userResult.insertId);
  fixtureUserIds.push(userId);
  await db.execute(
    `INSERT INTO teachers
      (user_id,prefix_id,prefix,firstname,lastname,position_id,position_name,employment_type,employment_status)
     VALUES(? ,?,'นาย','ทดสอบระบบ',?,?,?,'civil_servant','ปฏิบัติงาน')`,
    [userId, prefixId, label, positionId, positionName],
  );
  return userId;
}

let browser;
try {
  const [[admin]] = await db.query(
    `SELECT u.id,u.session_version
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
     WHERE u.role='admin' AND u.deleted_at IS NULL
       AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
     ORDER BY u.id LIMIT 1`,
  );
  const [[prefix]] = await db.query(
    `SELECT id FROM ref_prefixes
     WHERE is_active=TRUE AND person_type IN ('staff','all')
     ORDER BY sort_order,id LIMIT 1`,
  );
  const [[position]] = await db.query(
    `SELECT id,name_th FROM staff_positions
     WHERE is_active=TRUE AND code<>'trainee'
     ORDER BY sort_order,id LIMIT 1`,
  );
  const [[activeYear]] = await db.query(
    "SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1",
  );
  assert.ok(admin && prefix && position && activeYear, "QA requires an admin and active master data");

  const roomMarker = randomBytes(4).toString("hex");
  for (const [room, label] of [[1, "A"], [2, "B"]]) {
    const [result] = await db.execute(
      `INSERT INTO classrooms(academic_year_id,class_level,room,name)
       VALUES(?,?,?,?)`,
      [activeYear.id, `Q${roomMarker}`, room, `QA ห้อง ${label} ${roomMarker}`],
    );
    fixtureClassroomIds.push(Number(result.insertId));
  }
  const [classroomId, secondClassroomId] = fixtureClassroomIds;

  const firstAdvisorId = await createStaffFixture("ครูที่ปรึกษาคนที่หนึ่ง", prefix.id, position.id, position.name_th);
  const secondAdvisorId = await createStaffFixture("ครูที่ปรึกษาคนที่สอง", prefix.id, position.id, position.name_th);
  await db.execute(
    `INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary)
     VALUES(?,?,TRUE)`,
    [classroomId, firstAdvisorId],
  );

  browser = await chromium.launch();
  const context = await browser.newContext();
  await context.addCookies([{
    name: "ncss_session",
    url: baseUrl,
    value: sessionCookie(admin),
  }]);

  const page = await context.newPage();
  await page.goto(`${baseUrl}/people/staff/${secondAdvisorId}`);
  await page.locator('#staff-profile-form').getByRole("button", { name: "แก้ไขข้อมูล" }).click();
  const staffForm = page.locator('#staff-profile-form form');
  await staffForm.locator('[name="reason"]').fill("QA ตรวจการบันทึกแฟ้มบุคลากร");
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST"),
    staffForm.getByRole("button", { name: "บันทึกแฟ้มบุคลากร" }).click(),
  ]);
  await assert.doesNotReject(async () => {
    await staffForm.getByRole("status").filter({ hasText: "บันทึกข้อมูลบุคลากรเรียบร้อยแล้ว" }).waitFor();
  }, "an unchanged valid staff profile must save successfully");

  await staffForm.locator('[name="citizenId"]').fill("123");
  await page.getByRole("button", { name: "ครอบครัว", exact: true }).click();
  await staffForm.locator('[name="fatherName"]').fill("บิดาทดสอบเก็บค่าฟอร์ม");
  await page.getByRole("button", { name: "ตำแหน่งงาน", exact: true }).click();
  await staffForm.locator('[name="reason"]').fill("QA ตรวจข้อความข้อมูลไม่ถูกต้อง");
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST"),
    staffForm.getByRole("button", { name: "บันทึกแฟ้มบุคลากร" }).click(),
  ]);
  await staffForm.getByRole("alert")
    .filter({ hasText: "เลขประจำตัวประชาชนต้องเป็นตัวเลข 13 หลัก" })
    .waitFor();
  await page.locator('#staff-profile-form button[aria-current="step"]')
    .filter({ hasText: "ข้อมูลส่วนตัว" })
    .waitFor({ timeout: 2000 });
  assert.equal(
    await page.getByRole("button", { name: "ข้อมูลส่วนตัว", exact: true }).getAttribute("aria-current"),
    "step",
    "the section containing the failed field must open automatically",
  );
  assert.equal(
    await staffForm.locator('[name="citizenId"]').evaluate((field) => field === document.activeElement),
    true,
    "focus must move to the failed field",
  );
  assert.equal(await staffForm.locator('[name="citizenId"]').getAttribute("aria-invalid"), "true");
  assert.equal(await staffForm.locator('[name="fatherName"]').inputValue(), "บิดาทดสอบเก็บค่าฟอร์ม");
  const invalidFeedback = await staffForm.getByRole("alert").textContent();
  assert.match(invalidFeedback ?? "", /เลขประจำตัวประชาชนต้องเป็นตัวเลข 13 หลัก/);
  await staffForm.locator('[name="citizenId"]').fill("12");
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST"),
    staffForm.getByRole("button", { name: "บันทึกแฟ้มบุคลากร" }).click(),
  ]);
  await staffForm.getByRole("alert").filter({ hasText: "เลขประจำตัวประชาชนต้องเป็นตัวเลข 13 หลัก" }).waitFor();
  assert.equal(
    await staffForm.locator('[name="citizenId"]').evaluate((field) => field === document.activeElement),
    true,
    "repeat validation must focus the failed field even when its section is already open",
  );
  if (process.env.QA_CAPTURE === "1") {
    await page.locator("#staff-profile-form").screenshot({
      path: resolve(captureDirectory, "desktop.png"),
    });
  }

  const advisorPage = await context.newPage();
  await advisorPage.goto(`${baseUrl}/people/staff/${secondAdvisorId}`);
  await advisorPage.locator('#staff-advisor-form').getByRole("button", { name: "แก้ไขข้อมูล" }).click();
  const advisorForm = advisorPage.locator('#staff-advisor-form form');
  await advisorForm.locator('[name="classroomId"]').selectOption(String(classroomId));
  await advisorForm.locator('[name="reason"]').fill("QA เพิ่มครูที่ปรึกษาร่วม");
  await Promise.all([
    advisorPage.waitForResponse((response) => response.request().method() === "POST"),
    advisorForm.getByRole("button", { name: "บันทึกห้องที่ปรึกษา" }).click(),
  ]);
  await advisorForm.getByRole("status").filter({ hasText: "บันทึกห้องที่ปรึกษาเรียบร้อยแล้ว" }).waitFor();

  const [advisorRows] = await db.execute(
    `SELECT teacher_user_id,is_primary
     FROM classroom_advisors
     WHERE classroom_id=? AND teacher_user_id IN (?,?)
     ORDER BY teacher_user_id`,
    [classroomId, firstAdvisorId, secondAdvisorId],
  );
  assert.equal(
    advisorRows.length,
    2,
    "adding a co-advisor must preserve the teacher already assigned to the classroom",
  );
  assert.equal(
    advisorRows.filter((row) => Boolean(row.is_primary)).length,
    1,
    "a classroom with co-advisors must retain exactly one primary advisor",
  );

  const primaryAdvisorPage = await context.newPage();
  await primaryAdvisorPage.goto(`${baseUrl}/people/staff/${firstAdvisorId}`);
  await primaryAdvisorPage.locator('#staff-advisor-form').getByRole("button", { name: "แก้ไขข้อมูล" }).click();
  const primaryAdvisorForm = primaryAdvisorPage.locator('#staff-advisor-form form');
  await primaryAdvisorForm.locator('[name="classroomId"]').selectOption(String(classroomId));
  await primaryAdvisorForm.locator('[name="reason"]').fill("QA บันทึกที่ปรึกษาหลักในห้องเดิม");
  await Promise.all([
    primaryAdvisorPage.waitForResponse((response) => response.request().method() === "POST"),
    primaryAdvisorForm.getByRole("button", { name: "บันทึกห้องที่ปรึกษา" }).click(),
  ]);
  await primaryAdvisorForm.getByRole("status").filter({ hasText: "บันทึกห้องที่ปรึกษาเรียบร้อยแล้ว" }).waitFor();
  const [sameRoomRows] = await db.execute(
    `SELECT teacher_user_id,is_primary
     FROM classroom_advisors
     WHERE classroom_id=? AND teacher_user_id IN (?,?)`,
    [classroomId, firstAdvisorId, secondAdvisorId],
  );
  assert.equal(sameRoomRows.length, 2, "saving the same room must preserve co-advisors");
  assert.equal(
    sameRoomRows.filter((row) => Boolean(row.is_primary)).length,
    1,
    "saving the same room must retain exactly one primary advisor",
  );
  assert.equal(
    Boolean(sameRoomRows.find((row) => Number(row.teacher_user_id) === firstAdvisorId)?.is_primary),
    true,
    "saving the same room must preserve the existing primary advisor",
  );

  const roomManagementPage = await context.newPage();
  roomManagementPage.on("dialog", (dialog) => dialog.accept());
  await roomManagementPage.goto(
    `${baseUrl}/admin/master-data?tab=classrooms&classroomId=${secondClassroomId}#classroom-advisors`,
  );
  const roomForm = roomManagementPage.locator("#classroom-advisors aside form");
  await roomForm.locator(`[name="advisorUserIds"][value="${firstAdvisorId}"]`).check();
  await roomForm.locator(`[name="primaryAdvisorUserId"][value="${firstAdvisorId}"]`).check();
  await roomForm.locator('[name="reason"]').fill("QA ย้ายครูที่ปรึกษาหลักจากมุมห้อง");
  await Promise.all([
    roomManagementPage.waitForResponse((response) => response.request().method() === "POST"),
    roomForm.getByRole("button", { name: "บันทึกครูที่ปรึกษา" }).click(),
  ]);
  await roomForm.getByRole("status").filter({ hasText: "บันทึกครูที่ปรึกษาของห้องเรียบร้อยแล้ว" }).waitFor();
  const [promotedRows] = await db.execute(
    `SELECT teacher_user_id,is_primary
     FROM classroom_advisors
     WHERE classroom_id=? AND teacher_user_id IN (?,?)`,
    [classroomId, firstAdvisorId, secondAdvisorId],
  );
  assert.equal(promotedRows.length, 1, "removing one co-advisor must preserve the other advisor");
  assert.equal(Number(promotedRows[0].teacher_user_id), secondAdvisorId);
  assert.equal(Boolean(promotedRows[0].is_primary), true, "the remaining advisor must be promoted to primary");

  await roomManagementPage.goto(
    `${baseUrl}/admin/master-data?tab=classrooms&classroomId=${secondClassroomId}#classroom-advisors`,
  );
  const multiAdvisorForm = roomManagementPage.locator("#classroom-advisors aside form");
  await multiAdvisorForm.locator(`[name="advisorUserIds"][value="${secondAdvisorId}"]`).check();
  await multiAdvisorForm.locator(`[name="primaryAdvisorUserId"][value="${secondAdvisorId}"]`).check();
  await multiAdvisorForm.locator('[name="reason"]').fill("QA บันทึกที่ปรึกษาหลายคนจากมุมห้อง");
  await Promise.all([
    roomManagementPage.waitForResponse((response) => response.request().method() === "POST"),
    multiAdvisorForm.getByRole("button", { name: "บันทึกครูที่ปรึกษา" }).click(),
  ]);
  await multiAdvisorForm.getByRole("status").filter({ hasText: "บันทึกครูที่ปรึกษาของห้องเรียบร้อยแล้ว" }).waitFor();
  const [roomManagedRows] = await db.execute(
    `SELECT teacher_user_id,is_primary
     FROM classroom_advisors
     WHERE classroom_id=? AND teacher_user_id IN (?,?)
     ORDER BY teacher_user_id`,
    [secondClassroomId, firstAdvisorId, secondAdvisorId],
  );
  assert.equal(roomManagedRows.length, 2, "room management must save multiple advisors");
  assert.equal(
    roomManagedRows.filter((row) => Boolean(row.is_primary)).length,
    1,
    "room management must keep exactly one primary advisor",
  );
  const [[roomAudit]] = await db.execute(
    `SELECT COUNT(*) count
     FROM audit_logs
     WHERE action='update_classroom_advisors'
       AND entity_table='classroom_advisors'
       AND entity_id=?`,
    [secondClassroomId],
  );
  assert.equal(Number(roomAudit.count) >= 2, true, "room management must write an audit log");

  const mobileContext = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    viewport: { height: 844, width: 390 },
  });
  await mobileContext.addCookies([{
    name: "ncss_session",
    url: baseUrl,
    value: sessionCookie(admin),
  }]);
  const mobilePage = await mobileContext.newPage();
  await mobilePage.goto(
    `${baseUrl}/admin/master-data?tab=classrooms&classroomId=${secondClassroomId}#classroom-advisors`,
  );
  await mobilePage.getByRole("heading", { name: "ครูที่ปรึกษาตามห้อง" }).waitFor();
  await mobilePage.getByRole("heading", { name: `จัดการ QA ห้อง B ${roomMarker}` }).waitFor();
  await mobilePage.getByLabel("เลือกห้องเรียนเพื่อจัดการ").selectOption(String(classroomId));
  await mobilePage.getByRole("heading", { name: `จัดการ QA ห้อง A ${roomMarker}` }).waitFor();
  assert.equal(
    await mobilePage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    true,
    "classroom advisor management must not overflow the mobile viewport",
  );
  if (process.env.QA_CAPTURE === "1") {
    await mobilePage.goto(`${baseUrl}/people/staff/${secondAdvisorId}`);
    await mobilePage.locator("#staff-profile-form").getByRole("button", { name: "แก้ไขข้อมูล" }).click();
    const mobileStaffForm = mobilePage.locator("#staff-profile-form form");
    await mobileStaffForm.locator('[name="citizenId"]').fill("123");
    await mobileStaffForm.locator('[name="reason"]').fill("QA ตรวจข้อผิดพลาดบนมือถือ");
    await Promise.all([
      mobilePage.waitForResponse((response) => response.request().method() === "POST"),
      mobileStaffForm.getByRole("button", { name: "บันทึกแฟ้มบุคลากร" }).click(),
    ]);
    await mobileStaffForm.getByRole("alert").filter({ hasText: "เลขประจำตัวประชาชนต้องเป็นตัวเลข 13 หลัก" }).waitFor();
    assert.equal(
      await mobilePage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      true,
      "staff profile recovery must not overflow the mobile viewport",
    );
    await mobilePage.locator("#staff-profile-form").screenshot({
      path: resolve(captureDirectory, "mobile.png"),
    });
  }
  await mobileContext.close();

  await page.goto(`${baseUrl}/people/staff/${secondAdvisorId}`);
  await page.locator('#staff-profile-form').getByRole("button", { name: "แก้ไขข้อมูล" }).click();
  await page.locator('#staff-profile-form').getByRole("button", { name: "ตำแหน่งงาน" }).click();
  const deactivatePrimaryForm = page.locator('#staff-profile-form form');
  await deactivatePrimaryForm.locator('[name="employmentStatus"]').selectOption("ลาออก");
  await deactivatePrimaryForm.locator('[name="reason"]').fill("QA ถอดครูหลักที่พ้นสภาพ");
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST"),
    deactivatePrimaryForm.getByRole("button", { name: "บันทึกแฟ้มบุคลากร" }).click(),
  ]);
  await deactivatePrimaryForm.getByRole("status").filter({ hasText: "บันทึกข้อมูลบุคลากรเรียบร้อยแล้ว" }).waitFor();
  const [afterDeactivationRows] = await db.execute(
    `SELECT teacher_user_id,is_primary
     FROM classroom_advisors
     WHERE classroom_id=?`,
    [secondClassroomId],
  );
  assert.deepEqual(
    afterDeactivationRows.map((row) => ({
      isPrimary: Boolean(row.is_primary),
      teacherUserId: Number(row.teacher_user_id),
    })),
    [{ isPrimary: true, teacherUserId: firstAdvisorId }],
    "deactivating the primary advisor must promote the remaining co-advisor",
  );

  console.log(JSON.stringify({
    advisorCoassignment: "passed",
    advisorRoomManagement: "passed",
    advisorRoomManagementAudit: "passed",
    advisorRoomManagementMobile: "passed",
    advisorPrimaryPromotion: "passed",
    advisorPrimaryPromotionAfterDeactivation: "passed",
    advisorSameRoomPrimaryPreservation: "passed",
    staffProfileInvalidFeedback: invalidFeedback?.trim(),
    staffProfileValidSave: "passed",
  }, null, 2));
} finally {
  if (browser) await browser.close();
  if (fixtureUserIds.length) {
    const placeholders = fixtureUserIds.map(() => "?").join(",");
    await db.execute(
      `DELETE FROM audit_logs
       WHERE entity_id IN (${placeholders})
         AND ((entity_table='teachers' AND action='edit_staff_profile_details')
           OR (entity_table='classroom_advisors' AND action='update_advisor_assignment'))`,
      fixtureUserIds,
    );
    await db.execute(`DELETE FROM classroom_advisors WHERE teacher_user_id IN (${placeholders})`, fixtureUserIds);
    await db.execute(`DELETE FROM staff_employment_history WHERE teacher_id IN (SELECT id FROM teachers WHERE user_id IN (${placeholders}))`, fixtureUserIds);
    await db.execute(`DELETE FROM teachers WHERE user_id IN (${placeholders})`, fixtureUserIds);
    await db.execute(`DELETE FROM users WHERE id IN (${placeholders})`, fixtureUserIds);
  }
  if (fixtureClassroomIds.length) {
    const placeholders = fixtureClassroomIds.map(() => "?").join(",");
    await db.execute(`DELETE FROM audit_logs WHERE entity_table='classroom_advisors' AND entity_id IN (${placeholders})`, fixtureClassroomIds);
    await db.execute(`DELETE FROM classrooms WHERE id IN (${placeholders})`, fixtureClassroomIds);
  }
  await db.end();
}
