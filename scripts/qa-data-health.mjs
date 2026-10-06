import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { chromium } from "@playwright/test";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());

const baseUrl = process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3102";
const parsedBaseUrl = new URL(baseUrl);
assert.ok(["127.0.0.1", "localhost"].includes(parsedBaseUrl.hostname), "QA_LOCALHOST_ONLY");
assert.ok(process.env.AUTH_SECRET, "AUTH_SECRET_REQUIRED");

const databaseUrl = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(
  ["127.0.0.1", "localhost"].includes(databaseUrl.hostname)
    && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(databaseUrl.pathname),
  "QA_TEST_DATABASE_REQUIRED",
);
databaseUrl.searchParams.delete("ssl-mode");

const db = await mysql.createConnection(databaseUrl.toString());
const fixtureIds = [];
let studentFixtureId;
let adminFixtureId;
let browser;

function sessionCookie(account) {
  const payload = Buffer.from(JSON.stringify({
    accountType: "staff",
    issuedAt: Date.now(),
    sessionVersion: Number(account.session_version),
    userId: Number(account.id),
  }), "utf8").toString("base64url");
  const signature = createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex");
  return `${payload}.${signature}`;
}

try {
  const suffix = randomBytes(6).toString("hex");
  const [adminFixture] = await db.execute(
    `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
     VALUES(?,?,'นาย','QA','Data Health Admin','admin')`,
    [`qa_health_admin_${suffix}`, `disabled-${randomBytes(24).toString("hex")}`],
  );
  adminFixtureId = Number(adminFixture.insertId);
  const admin = { id: adminFixtureId, session_version: 0 };

  const [profileUser] = await db.execute(
    `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
     VALUES(?,?,'นาย','ทดสอบสุขภาพข้อมูล','ขาดข้อมูลหลัก','teacher')`,
    [`qa_health_profile_${suffix}`, `disabled-${randomBytes(24).toString("hex")}`],
  );
  fixtureIds.push(Number(profileUser.insertId));
  await db.execute(
    `INSERT INTO teachers(user_id,employee_code,prefix,firstname,lastname,position_name,employment_status)
     VALUES(?,?,'นาย','ทดสอบสุขภาพข้อมูล','ขาดข้อมูลหลัก','ม.1/1','ปฏิบัติงาน')`,
    [profileUser.insertId, `QAH${suffix}`],
  );

  const [accountOnlyUser] = await db.execute(
    `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
     VALUES(?,?,'นางสาว','ทดสอบสุขภาพข้อมูล','ไม่มีแฟ้มบุคลากร','teacher')`,
    [`qa_health_account_${suffix}`, `disabled-${randomBytes(24).toString("hex")}`],
  );
  fixtureIds.push(Number(accountOnlyUser.insertId));

  const [studentFixture] = await db.execute(
    `INSERT INTO students
      (student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code)
     VALUES(?,'เด็กชาย','ทดสอบสุขภาพนักเรียน','ขาดข้อมูลหลัก','ม.1',1,?,'กำลังศึกษา','studying')`,
    [`QAH${suffix}`, admin.id],
  );
  studentFixtureId = Number(studentFixture.insertId);

  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { height: 900, width: 1440 } });
  await context.addCookies([{
    name: "ncss_session",
    url: baseUrl,
    value: sessionCookie(admin),
  }]);
  const page = await context.newPage();

  await page.goto(
    `${baseUrl}/admin/data-health?category=${encodeURIComponent("บุคลากร")}&issueType=staff_without_position`,
    { waitUntil: "networkidle" },
  );
  await page.getByRole("heading", { name: "ความพร้อมข้อมูลบุคลากร" }).waitFor();
  const positionRow = page.locator("tr").filter({ hasText: "ทดสอบสุขภาพข้อมูล ขาดข้อมูลหลัก" });
  await positionRow.waitFor();
  assert.match(
    await positionRow.getByRole("link", { name: "เลือกตำแหน่ง" }).getAttribute("href"),
    new RegExp(`^/people/staff/${profileUser.insertId}\\?.*#staff-profile-form$`),
  );

  await page.goto(
    `${baseUrl}/admin/data-health?category=${encodeURIComponent("บุคลากร")}&issueType=staff_without_prefix`,
    { waitUntil: "networkidle" },
  );
  const prefixRow = page.locator("tr").filter({ hasText: "ทดสอบสุขภาพข้อมูล ขาดข้อมูลหลัก" });
  await prefixRow.waitFor();
  await prefixRow.getByRole("link", { name: "เลือกคำนำหน้า" }).waitFor();

  await page.goto(
    `${baseUrl}/admin/data-health?category=${encodeURIComponent("บุคลากร")}&issueType=staff_without_profile`,
    { waitUntil: "networkidle" },
  );
  await page.locator("tr").filter({ hasText: "ทดสอบสุขภาพข้อมูล ไม่มีแฟ้มบุคลากร" }).waitFor();

  const studentIssueCases = [
    ["student_without_enrollment", "จัดการทะเบียนเรียน", "student-classroom-form"],
    ["student_without_birth_date", "เพิ่มวันเกิด", "student-profile-form:registration"],
    ["student_without_prefix", "ตรวจคำนำหน้า", "student-profile-form:registration"],
    ["student_without_guardian", "เพิ่มผู้ปกครอง", "student-profile-form:parents"],
    ["student_without_address", "เพิ่มที่อยู่", "student-profile-form:addresses"],
  ];
  for (const [issueType, actionLabel, formAnchor] of studentIssueCases) {
    await page.goto(
      `${baseUrl}/admin/data-health?category=${encodeURIComponent("นักเรียน")}&issueType=${issueType}`,
      { waitUntil: "networkidle" },
    );
    await page.getByRole("heading", { name: "ความพร้อมข้อมูลนักเรียน" }).waitFor();
    const row = page.locator("tr").filter({ hasText: "ทดสอบสุขภาพนักเรียน ขาดข้อมูลหลัก" });
    await row.waitFor();
    assert.match(
      await row.getByRole("link", { name: actionLabel }).getAttribute("href"),
      new RegExp(`^/people/students/${studentFixtureId}\\?.*#${formAnchor}$`),
    );
  }

  await page.goto(
    `${baseUrl}/people/students/${studentFixtureId}?returnTo=%2Fadmin%2Fdata-health#student-profile-form:parents`,
    { waitUntil: "networkidle" },
  );
  const parentSection = page.getByRole("navigation", { name: "หมวดที่กำลังแก้ไข" })
    .getByRole("button", { name: "ผู้ปกครอง" });
  await parentSection.waitFor();
  assert.equal(await parentSection.getAttribute("aria-current"), "step");

  await page.goto(
    `${baseUrl}/people/students/${studentFixtureId}?returnTo=%2Fadmin%2Fdata-health#student-classroom-form`,
    { waitUntil: "networkidle" },
  );
  await page.locator("#student-classroom-form").getByRole("button", { name: "บันทึกห้อง/เลขที่" }).waitFor();

  await page.goto(`${baseUrl}/admin/data-health`, { waitUntil: "networkidle" });
  assert.equal(await page.locator("text=student_without_account").count(), 0);

  const [[invalidAdvisorRoom]] = await db.query(
    `SELECT c.id,c.name
     FROM academic_years ay
     INNER JOIN classrooms c ON c.academic_year_id=ay.id
     INNER JOIN classroom_advisors ca ON ca.classroom_id=c.id
     WHERE ay.is_active=TRUE
     GROUP BY c.id,c.name
     HAVING SUM(CASE WHEN ca.is_primary=TRUE THEN 1 ELSE 0 END)<>1
        OR SUM(CASE WHEN ca.is_primary IS NULL OR ca.is_primary NOT IN (0,1) THEN 1 ELSE 0 END)>0
     ORDER BY c.id
     LIMIT 1`,
  );
  if (invalidAdvisorRoom) {
    await page.goto(
      `${baseUrl}/admin/data-health?category=${encodeURIComponent("ห้องเรียน")}&issueType=classroom_advisor_primary_invalid`,
      { waitUntil: "networkidle" },
    );
    const roomRow = page.locator("tr").filter({ hasText: invalidAdvisorRoom.name }).first();
    await roomRow.waitFor();
    assert.equal(
      await roomRow.getByRole("link", { name: "เลือกครูที่ปรึกษาหลัก" }).getAttribute("href"),
      `/admin/master-data?tab=classrooms&classroomId=${invalidAdvisorRoom.id}#classroom-advisors`,
    );
  }

  if (process.env.QA_CAPTURE === "1") {
    const captureDirectory = resolve(process.env.QA_CAPTURE_DIR || "qa-artifacts/data-health");
    mkdirSync(captureDirectory, { recursive: true });
    await page.goto(
      `${baseUrl}/admin/data-health?category=${encodeURIComponent("บุคลากร")}`,
      { waitUntil: "networkidle" },
    );
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close()));
    await page.screenshot({ fullPage: true, path: resolve(captureDirectory, "desktop.png") });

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
      `${baseUrl}/admin/data-health?category=${encodeURIComponent("นักเรียน")}`,
      { waitUntil: "networkidle" },
    );
    await mobilePage.evaluate(() => document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close()));
    assert.equal(
      await mobilePage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      true,
      "Data Health must not overflow the mobile viewport",
    );
    await mobilePage.screenshot({ fullPage: true, path: resolve(captureDirectory, "mobile.png") });
    await mobileContext.close();
  }

  console.log(JSON.stringify({
    directProfileLink: "passed",
    staffIssueFilters: "passed",
    staffIssueSummary: "passed",
    studentIssueFilters: "passed",
    studentRecoveryLinks: "passed",
    studentEditorDeepLinks: "passed",
    lazyStudentAccountNotFlagged: "passed",
    advisorPrimaryRecoveryLink: invalidAdvisorRoom ? "passed" : "not applicable: no invalid active room",
  }));
} finally {
  await browser?.close();
  if (studentFixtureId) await db.execute("DELETE FROM students WHERE id=?", [studentFixtureId]);
  if (fixtureIds.length) {
    await db.query("DELETE FROM teachers WHERE user_id IN (?)", [fixtureIds]);
    await db.query("DELETE FROM users WHERE id IN (?)", [fixtureIds]);
  }
  if (adminFixtureId) await db.execute("DELETE FROM users WHERE id=?", [adminFixtureId]);
  await db.end();
  console.log("DATA_HEALTH_FIXTURE_CLEANUP=COMPLETE");
}
