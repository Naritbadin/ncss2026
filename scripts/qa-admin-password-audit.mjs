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
const fixture = { adminId: null, teacherId: null };
let browser;

function sessionCookie(userId, sessionVersion = 0) {
  const issuedAt = Date.now();
  const payload = Buffer.from(JSON.stringify({
    accountType: "staff",
    expiresAt: issuedAt + 8 * 60 * 60 * 1_000,
    issuedAt,
    remember: false,
    sessionVersion,
    userId,
  })).toString("base64url");
  return `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}`;
}

try {
  const [admin] = await db.execute(
    "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Password Admin','admin')",
    [`qa_password_admin_${token}`, `disabled-${token}`],
  );
  fixture.adminId = Number(admin.insertId);
  const [teacher] = await db.execute(
    "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นางสาว','QA','Password Teacher','teacher')",
    [`qa_password_teacher_${token}`, `disabled-${token}`],
  );
  fixture.teacherId = Number(teacher.insertId);

  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const adminCookie = sessionCookie(fixture.adminId);
  const oldTeacherCookie = sessionCookie(fixture.teacherId);
  const teacherContext = await browser.newContext();
  await teacherContext.addCookies([{ name: "ncss_session", url: baseUrl, value: oldTeacherCookie }]);
  const teacherPage = await teacherContext.newPage();
  await teacherPage.goto(`${baseUrl}/help`, { waitUntil: "load" });
  await expect(teacherPage).toHaveURL(`${baseUrl}/help`);
  await teacherPage.goto(`${baseUrl}/admin/passwords`, { waitUntil: "load" });
  await expect(teacherPage).toHaveURL(`${baseUrl}/teacher`);
  await expect(teacherPage.locator('[name="staffId"]')).toHaveCount(0);

  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: adminCookie }]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${baseUrl}/admin/passwords`, { waitUntil: "load" });
  await expect(page.getByRole("heading", { name: "รีเซ็ตรหัสผ่านบุคลากร" })).toBeVisible();
  const form = page.locator("form").filter({ has: page.locator('[name="staffId"]') });
  await form.locator('[name="staffId"]').selectOption(String(fixture.teacherId));
  await form.locator('[name="newPassword"]').fill(`NewPassword${token}`);
  await form.locator('[name="confirmPassword"]').fill("different-password");
  const [invalidResponse] = await Promise.all([
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    form.getByRole("button", { name: "รีเซ็ตรหัสผ่าน" }).click(),
  ]);
  assert.equal(invalidResponse.status(), 200);
  await expect(form.getByRole("alert")).toHaveText("กรุณาเลือกบุคลากรและกำหนดรหัสผ่าน 8-128 ตัวอักษรให้ตรงกัน");
  await expect(page).toHaveURL(`${baseUrl}/admin/passwords`);
  const [[unchanged]] = await db.query("SELECT session_version,password_hash FROM users WHERE id=?", [fixture.teacherId]);
  assert.equal(Number(unchanged.session_version), 0);
  assert.equal(unchanged.password_hash, `disabled-${token}`);
  console.log("ADMIN_PASSWORD_INVALID_INPUT_PRESERVED=PASSED");

  const validForm = page.locator("form").filter({ has: page.locator('[name="staffId"]') });
  await expect(validForm).toBeVisible();
  await validForm.locator('[name="staffId"]').selectOption(String(fixture.teacherId));
  await validForm.locator('[name="newPassword"]').fill(`NewPassword${token}`);
  await validForm.locator('[name="confirmPassword"]').fill(`NewPassword${token}`);
  await Promise.all([
    page.waitForEvent("load"),
    validForm.getByRole("button", { name: "รีเซ็ตรหัสผ่าน" }).click(),
  ]);
  await expect(page.getByText("รีเซ็ตรหัสผ่านบุคลากรเรียบร้อยแล้ว")).toBeVisible();
  await expect(page.locator('[name="newPassword"]')).toBeEmpty();
  const [[changed]] = await db.query("SELECT session_version,password_hash FROM users WHERE id=?", [fixture.teacherId]);
  assert.equal(Number(changed.session_version), 1);
  assert.notEqual(changed.password_hash, unchanged.password_hash);
  await teacherPage.goto(`${baseUrl}/help`, { waitUntil: "load" });
  await expect(teacherPage).toHaveURL(`${baseUrl}/login`);
  console.log("ADMIN_PASSWORD_RESET_REVOKES_SESSION=PASSED");

  const [[audit]] = await db.query(
    "SELECT id,action,entity_table,entity_id FROM audit_logs WHERE actor_user_id=? AND action='password_reset' ORDER BY id DESC LIMIT 1",
    [fixture.adminId],
  );
  assert.equal(audit.entity_table, "users");
  assert.equal(Number(audit.entity_id), fixture.teacherId);
  await page.goto(`${baseUrl}/admin/audit?action=password_reset&entity=users&q=qa_password_admin_${token}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "ประวัติการทำรายการ (Audit Log)" })).toBeVisible();
  await expect(page.locator("article").filter({ hasText: "password_reset" })).toHaveCount(1);
  assert.deepEqual(errors, []);
  console.log("ADMIN_PASSWORD_AUDIT_FILTER=PASSED");
} finally {
  await browser?.close();
  if (fixture.adminId) await db.execute("DELETE FROM audit_logs WHERE actor_user_id=?", [fixture.adminId]);
  if (fixture.teacherId) await db.execute("DELETE FROM users WHERE id=?", [fixture.teacherId]);
  if (fixture.adminId) await db.execute("DELETE FROM users WHERE id=?", [fixture.adminId]);
  await db.end();
  console.log("ADMIN_PASSWORD_AUDIT_FIXTURE_CLEANUP=COMPLETE");
}
