import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import nextEnv from "@next/env";
import { chromium, expect } from "@playwright/test";
import mysql from "mysql2/promise";
import { parseCsv } from "../src/lib/csv.ts";

nextEnv.loadEnvConfig(process.cwd());
const baseUrl = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3102";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(baseUrl).hostname), "LOCALHOST_ONLY");
const url = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname)
  && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(url.pathname), "TEST_DATABASE_REQUIRED");
url.searchParams.delete("ssl-mode");
const db = await mysql.createConnection(url.toString());
const fixture = { actorId: null, teacherId: null, roomId: null, codes: [], studentIds: [] };
let browser;
try {
  const token = randomBytes(5).toString("hex");
  const [[year]] = await db.query("SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1");
  assert.ok(year, "TEST_ACTIVE_YEAR_REQUIRED");
  const [actor] = await db.execute("INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','CSV Import','admin')", [`qa_csv_${token}`, `disabled-${token}`]);
  fixture.actorId = actor.insertId;
  const [room] = await db.execute("INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',90,'ม.1/90')", [year.id]);
  fixture.roomId = room.insertId;
  const code = `QAC${token}`;
  fixture.codes.push(code);
  const payload = Buffer.from(JSON.stringify({ accountType: "staff", userId: actor.insertId, sessionVersion: 0, issuedAt: Date.now() })).toString("base64url");
  browser = await chromium.launch();
  const viewport = process.env.QA_MOBILE === "1" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const context = await browser.newContext({ viewport });
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}` }]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("dialog", dialog => dialog.accept());
  await page.goto(`${baseUrl}/admin/import-export`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText(`qa_csv_${token}`, { exact: true })).toBeVisible();
  const card = page.locator(".panel-surface").filter({ has: page.locator("#import-students-source") });
  const form = card.locator("#import-students-source");
  const headers = "student_code,prefix,firstname,lastname,classroom_name,student_number,birth_date,disadvantage_status";
  const csv = (studentCode = code, firstname = "นักเรียนใหม่", number = 1) => `${headers}\n${studentCode},เด็กชาย,${firstname},ทดสอบนำเข้า,ม.1/90,${number},2013-02-09,เด็กยากจน`;
  async function preview(input) {
    await form.locator('[name="csv"]').fill(input);
    await form.locator('[name="reason"]').fill("QA นำเข้า CSV ในฐานทดสอบเท่านั้น");
    await Promise.all([
      page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
      form.getByRole("button", { name: "ตรวจสอบข้อมูลก่อนนำเข้า" }).click(),
    ]);
    await expect(form.getByRole("button", { name: "ตรวจสอบข้อมูลก่อนนำเข้า" })).toBeEnabled({ timeout: 30000 });
  }
  async function commit() {
    const [response] = await Promise.all([
      page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
      card.getByRole("button", { name: "ยืนยันนำเข้าข้อมูลจริง" }).click(),
    ]);
    await expect(card.getByText("นำเข้าข้อมูลสำเร็จ", { exact: true })).toBeVisible({ timeout: 30000 });
    await expect(card.getByText("กำลังนำเข้า", { exact: true })).toHaveCount(0);
    return response.request();
  }
  await preview(csv());
  await expect(card.getByRole("button", { name: "ยืนยันนำเข้าข้อมูลจริง" })).toBeVisible();
  const [[before]] = await db.query("SELECT COUNT(*) count FROM students WHERE student_code=?", [code]);
  assert.equal(Number(before.count), 0, "preview must not insert records");
  await commit();
  const [[saved]] = await db.query("SELECT s.id,s.firstname,DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,s.disadvantage_status,se.student_number FROM students s JOIN student_enrollments se ON se.student_id=s.id WHERE s.student_code=?", [code]);
  assert.ok(saved);
  fixture.studentIds.push(saved.id);
  assert.equal(saved.firstname, "นักเรียนใหม่");
  assert.equal(saved.birth_date, "2013-02-09");
  assert.equal(saved.disadvantage_status, "เด็กยากจน");
  assert.equal(Number(saved.student_number), 1);
  const [prefixes] = await db.query("SELECT id,name_th FROM ref_prefixes WHERE is_active=TRUE AND person_type IN ('student','all') AND name_th IN ('เด็กชาย','เด็กหญิง')");
  const malePrefixes = prefixes.filter(prefix => prefix.name_th === "เด็กชาย");
  const femalePrefixes = prefixes.filter(prefix => prefix.name_th === "เด็กหญิง");
  assert.equal(malePrefixes.length, 1, "TEST_UNIQUE_STUDENT_PREFIX_REQUIRED");
  assert.equal(femalePrefixes.length, 1, "TEST_UNIQUE_STUDENT_PREFIX_REQUIRED");
  const profilePage = await context.newPage();
  profilePage.on("pageerror", error => errors.push(error.message));
  await profilePage.goto(`${baseUrl}/people/students/${saved.id}#student-profile-form`, { waitUntil: "domcontentloaded" });
  await expect(profilePage.locator('[name="prefixId"]')).toHaveValue(String(malePrefixes[0].id));
  await preview(csv(code, "แก้ไขชื่อ"));
  const replay = await commit();
  const [[updated]] = await db.query("SELECT COUNT(*) count,MAX(firstname) firstname FROM students WHERE student_code=?", [code]);
  assert.equal(Number(updated.count), 1, "reimport must update, not duplicate");
  assert.equal(updated.firstname, "แก้ไขชื่อ");
  await preview(csv(code, "แก้ไขคำนำหน้า").replace(",เด็กชาย,", ",เด็กหญิง,"));
  await commit();
  await profilePage.reload({ waitUntil: "domcontentloaded" });
  await expect(profilePage.locator('[name="prefixId"]')).toHaveValue(String(femalePrefixes[0].id));
  await profilePage.close();
  const download = await context.request.get(`${baseUrl}/admin/import-export/students.csv`);
  assert.equal(download.status(), 200);
  assert.ok(download.headers()["cache-control"].includes("no-store"));
  const exported = parseCsv(await download.text()).filter(student => student.student_code === code);
  assert.equal(exported.length, 1);
  assert.equal(exported[0].prefix, "เด็กหญิง");
  assert.equal(exported[0].birth_date, "2013-02-09");
  assert.equal(exported[0].disadvantage_status, "เด็กยากจน");
  assert.equal(exported[0].classroom_name, "ม.1/90");
  assert.equal(exported[0].student_number, "1");
  const blockedCode = `QAX${token}`;
  fixture.codes.push(blockedCode);
  await preview(csv(blockedCode));
  await expect(card.getByRole("alert")).toContainText("เลขที่ 1 ในห้อง ม.1/90 ถูกใช้แล้ว");
  await expect(card.getByRole("button", { name: "ยืนยันนำเข้าข้อมูลจริง" })).toHaveCount(0);
  const [[blocked]] = await db.query("SELECT COUNT(*) count FROM students WHERE student_code=?", [blockedCode]);
  assert.equal(Number(blocked.count), 0);
  const citizenId = `9${(BigInt(`0x${randomBytes(6).toString("hex")}`) % 1000000000000n).toString().padStart(12, "0")}`;
  await db.execute("UPDATE students SET citizen_id=? WHERE id=?", [citizenId, saved.id]);
  const identityHeaders = `${headers},citizen_id`;
  const identityRow = `${blockedCode},เด็กชาย,คนละคน,ทดสอบเลขบัตรซ้ำ,ม.1/90,2,2013-02-09,เด็กยากจน,${citizenId}`;
  await preview(`${identityHeaders}\n${identityRow}`);
  await expect(card.getByRole("alert")).toContainText("เลขประจำตัวประชาชนซ้ำ");
  await expect(card.getByRole("button", { name: "ยืนยันนำเข้าข้อมูลจริง" })).toHaveCount(0);
  const sameFileCode = `QAY${token}`;
  fixture.codes.push(sameFileCode);
  const unusedCitizenId = `8${citizenId.slice(1)}`;
  await preview(`${identityHeaders}\n${identityRow.replace(citizenId, unusedCitizenId)}\n${sameFileCode},เด็กหญิง,อีกคน,ทดสอบซ้ำในไฟล์,ม.1/90,3,2013-02-09,เด็กยากจน,${unusedCitizenId}`);
  await expect(card.getByRole("alert")).toContainText("เลขประจำตัวประชาชนซ้ำในไฟล์เดียวกัน");
  await expect(card.getByRole("button", { name: "ยืนยันนำเข้าข้อมูลจริง" })).toHaveCount(0);
  await db.execute("UPDATE students SET current_status_code='transferred',status='จำหน่าย' WHERE id=?", [saved.id]);
  await db.execute("UPDATE student_enrollments SET status='ย้ายออก',exited_at=DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR) WHERE student_id=?", [saved.id]);
  await db.execute("UPDATE student_accounts SET locked_at=UTC_TIMESTAMP(),session_version=session_version+1 WHERE student_id=?", [saved.id]);
  await preview(csv());
  await expect(card.getByRole("alert")).toContainText("กรุณาคืนสถานะผ่านเมนูวงจรชีวิต");
  await expect(card.getByRole("button", { name: "ยืนยันนำเข้าข้อมูลจริง" })).toHaveCount(0);
  await db.execute("UPDATE students SET deleted_at=UTC_TIMESTAMP() WHERE id=?", [saved.id]);
  await preview(csv());
  await expect(card.getByRole("alert")).toContainText("กรุณาคืนสถานะผ่านเมนูวงจรชีวิต");
  await expect(card.getByRole("button", { name: "ยืนยันนำเข้าข้อมูลจริง" })).toHaveCount(0);
  const stale = await context.request.post(replay.url(), {
    data: replay.postDataBuffer(), headers: { "content-type": replay.headers()["content-type"], "next-action": replay.headers()["next-action"], origin: baseUrl }, timeout: 10000,
  });
  assert.ok((await stale.text()).includes("กรุณาคืนสถานะผ่านเมนูวงจรชีวิต"), "commit must recheck lifecycle after preview");
  const [[inactive]] = await db.query("SELECT s.current_status_code,s.deleted_at,se.status,a.locked_at FROM students s JOIN student_enrollments se ON se.student_id=s.id JOIN student_accounts a ON a.student_id=s.id WHERE s.id=?", [saved.id]);
  assert.equal(inactive.current_status_code, "transferred");
  assert.equal(inactive.status, "ย้ายออก");
  assert.ok(inactive.deleted_at && inactive.locked_at, "failed imports must not reactivate the record or account");
  const inactiveExport = await context.request.get(`${baseUrl}/admin/import-export/students.csv`);
  assert.equal(parseCsv(await inactiveExport.text()).filter(student => student.student_code === code).length, 0, "current-student export must exclude inactive/deleted records");
  const [teacher] = await db.execute("INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','CSV Denied','teacher')", [`qa_csv_teacher_${token}`, `disabled-${token}`]);
  fixture.teacherId = teacher.insertId;
  const teacherPayload = Buffer.from(JSON.stringify({ accountType: "staff", userId: teacher.insertId, sessionVersion: 0, issuedAt: Date.now() })).toString("base64url");
  const denied = await context.request.post(replay.url(), {
    data: replay.postDataBuffer(),
    headers: { cookie: `ncss_session=${teacherPayload}.${createHmac("sha256", process.env.AUTH_SECRET).update(teacherPayload).digest("hex")}`, "content-type": replay.headers()["content-type"], "next-action": replay.headers()["next-action"], origin: baseUrl },
    maxRedirects: 0, timeout: 10000,
  });
  assert.ok(denied.headers()["x-action-redirect"]?.startsWith("/teacher") || denied.headers().location === "/teacher", "teachers must not import students directly");
  const deniedExport = await context.request.get(`${baseUrl}/admin/import-export/students.csv`, {
    headers: { cookie: `ncss_session=${teacherPayload}.${createHmac("sha256", process.env.AUTH_SECRET).update(teacherPayload).digest("hex")}` }, maxRedirects: 0,
  });
  assert.ok([303, 307].includes(deniedExport.status()));
  assert.equal(new URL(deniedExport.headers().location, baseUrl).pathname, "/teacher");
  assert.deepEqual(errors, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  console.log(JSON.stringify({ viewport, previewNoWrites: "passed", create: "passed", birthDate: "passed", disadvantage: "passed", updateWithoutDuplicate: "passed", prefixFormConsistency: "passed", studentExport: "passed", inactiveExcludedFromExport: "passed", completedFeedback: "passed", duplicateActiveNumber: "passed", duplicateCitizenId: "passed", duplicateCitizenInFile: "passed", transferredReentryBlocked: "passed", deletedReentryBlocked: "passed", commitRechecksLifecycle: "passed", deniedTeacherAction: "passed", deniedTeacherExport: "passed" }));
} finally {
  if (fixture.codes.length) {
    const [students] = await db.query("SELECT id FROM students WHERE student_code IN (?) AND advisor_id=?", [fixture.codes, fixture.actorId]);
    fixture.studentIds = [...new Set([...fixture.studentIds, ...students.map(row => row.id)])];
  }
  for (const id of fixture.studentIds) {
    await db.execute("DELETE FROM student_status_history WHERE student_id=?", [id]);
    await db.execute("DELETE FROM student_accounts WHERE student_id=?", [id]);
    await db.execute("DELETE FROM student_enrollment_history WHERE student_id=?", [id]);
    await db.execute("DELETE FROM student_enrollments WHERE student_id=?", [id]);
    await db.execute("DELETE FROM students WHERE id=?", [id]);
  }
  if (fixture.actorId) await db.execute("DELETE FROM audit_logs WHERE actor_user_id=?", [fixture.actorId]);
  if (fixture.roomId) await db.execute("DELETE FROM classrooms WHERE id=?", [fixture.roomId]);
  if (fixture.actorId) await db.execute("DELETE FROM users WHERE id=?", [fixture.actorId]);
  if (fixture.teacherId) await db.execute("DELETE FROM users WHERE id=?", [fixture.teacherId]);
  await db.end();
  await browser?.close();
  console.log("CSV_IMPORT_FIXTURE_CLEANUP=COMPLETE");
}
