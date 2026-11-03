import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";

import { chromium, expect } from "@playwright/test";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());
const databaseUrl = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(["127.0.0.1", "localhost"].includes(databaseUrl.hostname)
  && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(databaseUrl.pathname), "TEST_DATABASE_REQUIRED");
databaseUrl.searchParams.delete("ssl-mode");
const baseUrl = "http://127.0.0.1:3103";
const db = await mysql.createConnection(databaseUrl.toString());
const token = randomBytes(5).toString("hex");
const studentIds = [];
let classroomId;
let adminId;
let browser;
let server;
await mkdir(resolve("tmp"), { recursive: true });
const uploadRoot = await mkdtemp(resolve("tmp/qa-student-roster-"));

function session(account) {
  const issuedAt = Date.now();
  const payload = Buffer.from(JSON.stringify({
    accountType: "staff", expiresAt: issuedAt + 3_600_000, issuedAt,
    remember: false, sessionVersion: Number(account.session_version), userId: Number(account.id),
  })).toString("base64url");
  return `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}`;
}

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (server.exitCode !== null) throw new Error(`QA_SERVER_EXITED_${server.exitCode}`);
    try {
      const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) return;
    } catch { /* server is starting */ }
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error("QA_SERVER_NOT_READY");
}

try {
  const [adminResult] = await db.execute(
    "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Roster','admin')",
    [`qa_roster_${token}`, `disabled-${token}`],
  );
  adminId = Number(adminResult.insertId);
  const [[admin]] = await db.query("SELECT id,session_version FROM users WHERE id=?", [adminId]);
  const [[year]] = await db.query("SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1");
  const [[boyPrefix]] = await db.query("SELECT id FROM ref_prefixes WHERE name_th='เด็กชาย' AND is_active=TRUE LIMIT 1");
  const [[girlPrefix]] = await db.query("SELECT id FROM ref_prefixes WHERE name_th='เด็กหญิง' AND is_active=TRUE LIMIT 1");
  assert.ok(admin && year && boyPrefix && girlPrefix, "ADMIN_ACTIVE_YEAR_AND_PREFIXES_REQUIRED");
  const [classroom] = await db.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'QA',99,?)",
    [year.id, `QA เลขที่ ${token}`],
  );
  classroomId = Number(classroom.insertId);
  for (let index = 0; index < 3; index++) {
    const [student] = await db.execute(
      `INSERT INTO students(student_code,prefix_id,prefix,firstname,lastname,birth_date,class_level,room,advisor_id,status,current_status_code)
       VALUES(?,?,?,?,?,'2010-01-01','QA',99,?,'กำลังศึกษา','studying')`,
      [`qn${token}${index}`, index === 1 ? girlPrefix.id : boyPrefix.id,
        index === 1 ? "เด็กหญิง" : "เด็กชาย", `ทดสอบ${index + 1}`, "จัดเลขที่", adminId],
    );
    studentIds.push(Number(student.insertId));
    await db.execute(
      `INSERT INTO student_enrollments(student_id,academic_year_id,classroom_id,student_number,status,enrolled_at)
       VALUES(?,?,?,?,'กำลังศึกษา','2026-05-01')`,
      [student.insertId, year.id, classroomId, index + 1],
    );
  }

  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3103"], {
    env: { ...process.env, DATABASE_URL: databaseUrl.toString(), UPLOAD_ROOT: uploadRoot }, stdio: "ignore",
  });
  await waitForServer();
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(admin) }]);
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto(`${baseUrl}/admin/student-numbers?classroomId=${classroomId}`);
  await expect(page.getByRole("heading", { name: "จัดเลขที่นักเรียน" })).toBeVisible();
  if (process.env.QA_CAPTURE === "1") {
    await mkdir(resolve(".impeccable/review"), { recursive: true });
    await page.screenshot({ path: resolve(".impeccable/review/student-numbers-mobile.png"), fullPage: true });
    const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await desktop.addCookies([{ name: "ncss_session", url: baseUrl, value: session(admin) }]);
    const desktopPage = await desktop.newPage();
    await desktopPage.goto(`${baseUrl}/admin/student-numbers?classroomId=${classroomId}`);
    await expect(desktopPage.getByRole("heading", { name: "จัดเลขที่นักเรียน" })).toBeVisible();
    await desktopPage.screenshot({ path: resolve(".impeccable/review/student-numbers-desktop.png"), fullPage: true });
    await desktopPage.goto(`${baseUrl}/admin/student-prefixes`);
    await expect(desktopPage.getByRole("heading", { name: "จัดการคำนำหน้านักเรียน" })).toBeVisible();
    await desktopPage.screenshot({ path: resolve(".impeccable/review/student-prefixes-desktop.png"), fullPage: true });
    await desktop.close();
  }
  await page.getByRole("button", { name: "เลื่อน เด็กหญิงทดสอบ2 จัดเลขที่ ขึ้น" }).click();
  await page.getByPlaceholder("เช่น จัดลำดับทะเบียนห้องใหม่").fill("QA สลับเลขที่");
  assert.equal(await page.getByRole("button", { name: "ยืนยันเลขที่ใหม่" }).isDisabled(), false);
  if (process.env.QA_CAPTURE === "1") {
    await page.waitForTimeout(250);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.screenshot({ path: resolve(".impeccable/review/student-numbers-confirm-mobile.png") });
  }
  await page.getByRole("button", { name: "ยืนยันเลขที่ใหม่" }).click();
  await expect(page.getByText("จัดเลขที่เรียบร้อย 2 คน")).toBeVisible();
  const [numbers] = await db.query(
    "SELECT student_id,student_number FROM student_enrollments WHERE classroom_id=? ORDER BY student_id", [classroomId],
  );
  assert.deepEqual(numbers.map((row) => Number(row.student_number)), [2, 1, 3]);
  const [[changeCount]] = await db.query("SELECT COUNT(*) count FROM student_number_changes WHERE classroom_id=?", [classroomId]);
  assert.equal(Number(changeCount.count), 2);
  await expect(page.locator("ol li").first()).toContainText("เลขที่เดิม 1");
  const source = await page.getByRole("button", { name: "ลากจัดลำดับ เด็กหญิงทดสอบ2 จัดเลขที่" }).boundingBox();
  const target = await page.locator("ol li").nth(1).boundingBox();
  assert.ok(source && target);
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + 120, target.y + target.height / 2, { steps: 12 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect(page.locator("ol li").nth(1)).toContainText("ทดสอบ2");
  await page.getByPlaceholder("เช่น จัดลำดับทะเบียนห้องใหม่").fill("QA ลากจัดลำดับ");
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    page.getByRole("button", { name: "ยืนยันเลขที่ใหม่" }).click(),
  ]);
  await expect(page.getByText("จัดเลขที่เรียบร้อย 2 คน")).toBeVisible();
  const [draggedNumbers] = await db.query(
    "SELECT student_number FROM student_enrollments WHERE classroom_id=? ORDER BY student_id", [classroomId],
  );
  assert.deepEqual(draggedNumbers.map((row) => Number(row.student_number)), [1, 2, 3]);

  await page.goto(`${baseUrl}/admin/student-prefixes`);
  await expect(page.getByRole("heading", { name: "จัดการคำนำหน้านักเรียน" })).toBeVisible();
  if (process.env.QA_CAPTURE === "1") {
    await page.screenshot({ path: resolve(".impeccable/review/student-prefixes-mobile.png"), fullPage: true });
  }
  assert.equal(await page.getByText(`qn${token}1`, { exact: false }).count(), 1);
  await page.locator("label").filter({ hasText: `qn${token}1` }).locator("input[type=checkbox]").check();
  await page.getByPlaceholder("เช่น อายุครบ 15 ปี ตรวจสอบวันเกิดแล้ว").fill("QA อายุครบ 15 ปี");
  assert.equal(await page.getByRole("button", { name: "ยืนยัน 1 คน" }).isDisabled(), false);
  if (process.env.QA_CAPTURE === "1") {
    await page.waitForTimeout(250);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.screenshot({ path: resolve(".impeccable/review/student-prefixes-confirm-mobile.png") });
  }
  await page.getByRole("button", { name: "ยืนยัน 1 คน" }).click();
  await expect(page.getByText("เปลี่ยนคำนำหน้าเรียบร้อย 1 คน")).toBeVisible();
  const [[prefix]] = await db.query("SELECT prefix,prefix_id FROM students WHERE id=?", [studentIds[1]]);
  assert.equal(prefix.prefix, "นางสาว");
  assert.ok(Number(prefix.prefix_id) > 0);
  console.log(JSON.stringify({ studentRoster: "passed", mobileNumberSwap: "passed", numberHistory: "passed", prefixApproval: "passed" }));
} finally {
  if (browser) await browser.close();
  if (server && server.exitCode === null) server.kill("SIGTERM");
  if (studentIds.length) {
    await db.query("DELETE FROM audit_logs WHERE (entity_table='classrooms' AND entity_id=?) OR (entity_table='students' AND entity_id IN (?))", [classroomId, studentIds]);
    await db.query("DELETE FROM student_number_changes WHERE classroom_id=?", [classroomId]);
    await db.query("DELETE FROM student_enrollments WHERE classroom_id=?", [classroomId]);
    await db.query("DELETE FROM students WHERE id IN (?)", [studentIds]);
  }
  if (classroomId) await db.query("DELETE FROM classrooms WHERE id=?", [classroomId]);
  if (adminId) {
    await db.query("DELETE FROM audit_logs WHERE actor_user_id=?", [adminId]);
    await db.query("DELETE FROM users WHERE id=?", [adminId]);
  }
  await db.end();
  await rm(uploadRoot, { recursive: true, force: true });
}
