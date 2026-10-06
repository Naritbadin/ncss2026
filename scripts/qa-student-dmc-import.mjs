import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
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
const db = await mysql.createConnection(url.toString());
const fixture = { actorId: null, teacherId: null, roomIds: [], codes: [], studentIds: [], references: [] };
let browser;
const headers = [
  "เลขประจำตัวนักเรียน", "ชั้น", "ห้อง", "เลขประจำตัวนักเรียน", "เพศ", "คำนำหน้าชื่อ",
  "ชื่อ", "นามสกุล", "วันเกิด", "อายุ(ปี)", "น้ำหนัก", "ส่วนสูง", "กลุ่มเลือด", "ศาสนา",
  "เชื้อชาติ", "สัญชาติ", "บ้านเลขที่", "หมู่", "ถนน/ซอย", "ตำบล", "อำเภอ", "จังหวัด",
  "คำนำหน้าชื่อผู้ปกครอง", "ชื่อผู้ปกครอง", "นามสกุลผู้ปกครอง", "อาชีพของผู้ปกครอง",
  "ความเกี่ยวข้องของผู้ปกครองกับนักเรียน", "คำนำหน้าชื่อบิดา", "ชื่อบิดา", "นามสกุลบิดา",
  "อาชีพของบิดา", "คำนำหน้าชื่อมารดา", "ชื่อมารดา", "นามสกุลมารดา", "อาชีพของมารดา", "ความด้อยโอกาส",
];
try {
  const token = randomBytes(5).toString("hex");
  const [[year]] = await db.query("SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1");
  const [[term]] = await db.query("SELECT id FROM terms WHERE academic_year_id=? AND is_active=TRUE LIMIT 1", [year?.id]);
  assert.ok(year && term, "TEST_ACTIVE_YEAR_AND_TERM_REQUIRED");
  const refs = {};
  for (const [key, table] of [["province", "ref_provinces"], ["district", "ref_districts"], ["subdistrict", "ref_subdistricts"], ["religion", "ref_religions"], ["nationality", "ref_nationalities"], ["ethnicity", "ref_ethnicities"]]) {
    refs[key] = `QA DMC ${key} ${token}`;
    fixture.references.push({ table, name: refs[key] });
  }
  const [actor] = await db.execute("INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','DMC Import','admin')", [`qa_dmc_${token}`, `disabled-${token}`]);
  fixture.actorId = actor.insertId;
  const [teacher] = await db.execute("INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','DMC Advisor','teacher')", [`qa_dmc_teacher_${token}`, `disabled-${token}`]);
  fixture.teacherId = teacher.insertId;
  await db.execute("INSERT INTO teachers(user_id,firstname,lastname,employment_status) VALUES(?,'QA','DMC Advisor','ปฏิบัติงาน')", [teacher.insertId]);
  for (const number of [19, 20]) {
    const [room] = await db.execute("INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',?,?)", [year.id, number, `ม.1/${number}`]);
    fixture.roomIds.push(room.insertId);
    await db.execute("INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary) VALUES(?,?,TRUE)", [room.insertId, teacher.insertId]);
  }
  const code = `99${(BigInt(`0x${randomBytes(5).toString("hex")}`) % 10000000000n).toString().padStart(10, "0")}`;
  fixture.codes.push(code);
  const firstTwelve = `9${(BigInt(`0x${randomBytes(5).toString("hex")}`) % 100000000000n).toString().padStart(11, "0")}`;
  const sum = [...firstTwelve].reduce((total, digit, index) => total + Number(digit) * (13 - index), 0);
  const citizenId = `${firstTwelve}${(11 - (sum % 11)) % 10}`;
  const row = [citizenId, "ม.1", 19, code, "ช", "เด็กชาย", "นักเรียนจำลอง", `ทดสอบ${token}`, "9/2/2556", 13,
    42, 155, "-", refs.religion, refs.ethnicity, refs.nationality, "12/3", "4", "-", refs.subdistrict, refs.district, refs.province,
    "นาง", "ผู้ปกครอง", token, "เกษตรกรรม", "มารดา", "นาย", "บิดา", token, "รับจ้าง", "นาง", "มารดา", token, "เกษตรกรรม", "เด็กยากจน|กำพร้า"];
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
  await expect(page.getByText(`qa_dmc_${token}`, { exact: true })).toBeVisible();
  const card = page.locator(".panel-surface").filter({ has: page.locator("#dmc-import-source") });
  const form = card.locator("#dmc-import-source");
  let workbookCount = 0;
  const directory = path.resolve(".local/dmc-qa");
  const artifactNode = process.env.QA_ARTIFACT_NODE || path.join(homedir(), `.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/${process.platform === "win32" ? "node.exe" : "node"}`);
  const artifactModules = path.join(path.dirname(path.dirname(artifactNode)), "node_modules");
  await fs.access(path.join(artifactModules, "@oai/artifact-tool"));
  await fs.mkdir(directory, { recursive: true });
  const moduleLink = path.join(directory, "node_modules");
  try { await fs.lstat(moduleLink); }
  catch (error) {
    if (error.code !== "ENOENT") throw error;
    await fs.symlink(artifactModules, moduleLink, process.platform === "win32" ? "junction" : "dir");
  }
  await fs.copyFile("scripts/fixtures/build-dmc-qa-workbook.mjs", path.join(directory, "build-dmc-qa-workbook.mjs"));
  async function preview(rows) {
    const built = spawnSync(artifactNode, [path.join(directory, "build-dmc-qa-workbook.mjs")], {
      input: JSON.stringify({ headers, rows, outputDirectory: path.join(directory, "outputs"), render: workbookCount++ === 0 && process.env.QA_DMC_RENDER === "1" }), encoding: "utf8", timeout: 60000,
    });
    assert.equal(built.status, 0, built.stderr || "DMC_WORKBOOK_BUILD_FAILED");
    const buffer = await fs.readFile(path.join(directory, "outputs/dmc.xlsx"));
    await form.locator('input[type="file"]').setInputFiles({ name: "qa-dmc.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer });
    await form.getByRole("textbox").fill("QA DMC ใช้เฉพาะข้อมูลจำลองในฐานทดสอบ");
    await expect(form.getByRole("button", { name: "Preview และตรวจสอบข้อมูล" })).toBeEnabled();
    await Promise.all([
      page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
      form.getByRole("button", { name: "Preview และตรวจสอบข้อมูล" }).click(),
    ]);
    await expect(form.getByRole("button", { name: "Preview และตรวจสอบข้อมูล" })).toBeEnabled({ timeout: 30000 });
  }
  async function commit() {
    const [response] = await Promise.all([
      page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
      card.getByRole("button", { name: "ยืนยันอัปเดตข้อมูลจริง" }).click(),
    ]);
    await expect(card.getByText("อัปเดตข้อมูล DMC สำเร็จ", { exact: true })).toBeVisible({ timeout: 30000 });
    await expect(card.getByText("กำลังอัปเดต", { exact: true })).toHaveCount(0);
    return response.request();
  }
  await preview([row]);
  await expect(card.getByRole("button", { name: "ยืนยันอัปเดตข้อมูลจริง" })).toBeVisible();
  const [[before]] = await db.query("SELECT COUNT(*) count FROM students WHERE student_code=?", [code]);
  assert.equal(Number(before.count), 0, "preview must not write student data");
  await commit();
  const [[saved]] = await db.query("SELECT s.id,s.citizen_id,DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,s.disadvantage_status,se.classroom_id,se.student_number FROM students s JOIN student_enrollments se ON se.student_id=s.id WHERE s.student_code=?", [code]);
  assert.ok(saved);
  fixture.studentIds.push(saved.id);
  assert.equal(saved.citizen_id, citizenId);
  assert.equal(saved.birth_date, "2013-02-09");
  assert.equal(saved.disadvantage_status, "เด็กยากจน|กำพร้า");
  assert.equal(Number(saved.classroom_id), fixture.roomIds[0]);
  assert.equal(saved.student_number, null);
  const [[parents]] = await db.query("SELECT COUNT(*) count FROM student_parent_mappings WHERE student_id=?", [saved.id]);
  assert.equal(Number(parents.count), 3);
  const [[health]] = await db.query("SELECT weight_kg,height_cm FROM student_health_records WHERE student_id=?", [saved.id]);
  assert.equal(Number(health.weight_kg), 42);
  assert.equal(Number(health.height_cm), 155);
  const [[address]] = await db.query("SELECT house_no FROM student_addresses WHERE student_id=?", [saved.id]);
  assert.equal(address.house_no, "12/3");
  await db.execute("UPDATE student_enrollments SET student_number=7 WHERE student_id=?", [saved.id]);
  const [[accountBefore]] = await db.query("SELECT session_version FROM student_accounts WHERE student_id=?", [saved.id]);
  const updatedRow = [...row];
  updatedRow[6] = "แก้ไขชื่อจาก DMC";
  updatedRow[8] = "10/2/2556";
  updatedRow[10] = 43;
  updatedRow[16] = "13/3";
  updatedRow[23] = "แก้ไขผู้ปกครอง";
  updatedRow[35] = "เด็กยากจน";
  await preview([updatedRow]);
  await form.getByRole("textbox").fill("QA เปลี่ยนเหตุผลหลังพรีวิว");
  await expect(card.getByRole("button", { name: "ยืนยันอัปเดตข้อมูลจริง" })).toHaveCount(0);
  await preview([updatedRow]);
  const replay = await commit();
  const [[updated]] = await db.query("SELECT s.firstname,DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,s.disadvantage_status,se.student_number,a.session_version FROM students s JOIN student_enrollments se ON se.student_id=s.id JOIN student_accounts a ON a.student_id=s.id WHERE s.id=?", [saved.id]);
  assert.equal(updated.firstname, "แก้ไขชื่อจาก DMC");
  assert.equal(updated.birth_date, "2013-02-10");
  assert.equal(updated.disadvantage_status, "เด็กยากจน");
  assert.equal(Number(updated.student_number), 7, "updates in the same classroom must preserve assigned numbers");
  assert.equal(Number(updated.session_version), Number(accountBefore.session_version) + 1, "changing the birth-date login credential must revoke existing sessions");
  const [[guardian]] = await db.query("SELECT p.prefix,p.firstname,m.relationship_detail FROM parents p JOIN student_parent_mappings m ON m.parent_id=p.id WHERE m.student_id=? AND m.relationship_code='guardian'", [saved.id]);
  assert.equal(guardian.prefix, "นาง");
  assert.equal(guardian.firstname, "แก้ไขผู้ปกครอง");
  assert.equal(guardian.relationship_detail, "มารดา");
  const [[healthUpdated]] = await db.query("SELECT weight_kg FROM student_health_records WHERE student_id=?", [saved.id]);
  assert.equal(Number(healthUpdated.weight_kg), 43);
  const [[addressUpdated]] = await db.query("SELECT house_no FROM student_addresses WHERE student_id=?", [saved.id]);
  assert.equal(addressUpdated.house_no, "13/3");
  await preview([updatedRow]);
  await expect(card.getByText("เพิ่ม 0 คน · อัปเดต 0 คน · ย้ายห้อง 0 คน · ข้าม 1 คน", { exact: true })).toBeVisible();
  await commit();
  const [[skipped]] = await db.query("SELECT a.session_version,(SELECT COUNT(*) FROM student_parent_mappings WHERE student_id=a.student_id) parents,(SELECT COUNT(*) FROM student_status_history WHERE student_id=a.student_id) history FROM student_accounts a WHERE a.student_id=?", [saved.id]);
  assert.equal(Number(skipped.session_version), Number(updated.session_version));
  assert.equal(Number(skipped.parents), 3);
  assert.equal(Number(skipped.history), 1);
  const movedRow = [...updatedRow];
  movedRow[2] = 20;
  await preview([movedRow]);
  await commit();
  const [[moved]] = await db.query("SELECT classroom_id,student_number FROM student_enrollments WHERE student_id=?", [saved.id]);
  assert.equal(Number(moved.classroom_id), fixture.roomIds[1]);
  assert.equal(moved.student_number, null, "DMC does not specify new classroom numbers");
  const [history] = await db.query("SELECT classroom_id,student_number FROM student_enrollment_history WHERE student_id=?", [saved.id]);
  assert.equal(history.length, 1);
  assert.equal(Number(history[0].classroom_id), fixture.roomIds[0]);
  assert.equal(Number(history[0].student_number), 7);
  const collisionRow = [...movedRow];
  collisionRow[3] = String(BigInt(code) + 1n);
  fixture.codes.push(collisionRow[3]);
  await preview([collisionRow]);
  await expect(card.getByRole("alert")).toContainText("เลขบัตรประชาชนถูกใช้โดยรหัสนักเรียน");
  await expect(card.getByRole("button", { name: "ยืนยันอัปเดตข้อมูลจริง" })).toHaveCount(0);
  await preview([movedRow, collisionRow]);
  await expect(card.getByRole("alert")).toContainText("เลขบัตรประชาชนซ้ำในไฟล์");
  const invalidDateRow = [...movedRow];
  invalidDateRow[8] = "31/2/2556";
  await preview([invalidDateRow]);
  await expect(card.getByRole("alert")).toContainText("วันเกิดต้องเป็น วัน/เดือน/พ.ศ. ที่ถูกต้อง");
  await db.execute("UPDATE teachers SET employment_status='ย้ายออก' WHERE user_id=?", [teacher.insertId]);
  await preview([movedRow]);
  await expect(card.getByRole("alert")).toContainText("ยังไม่มีครูที่ปรึกษาที่ปฏิบัติงานอยู่");
  await db.execute("UPDATE teachers SET employment_status='ปฏิบัติงาน' WHERE user_id=?", [teacher.insertId]);
  await db.execute("UPDATE students SET current_status_code='transferred',status='จำหน่าย' WHERE id=?", [saved.id]);
  await db.execute("UPDATE student_enrollments SET status='ย้ายออก',exited_at=DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR) WHERE student_id=?", [saved.id]);
  await db.execute("UPDATE student_accounts SET locked_at=UTC_TIMESTAMP(),session_version=session_version+1 WHERE student_id=?", [saved.id]);
  await preview([movedRow]);
  await expect(card.getByRole("alert")).toContainText("กรุณารับกลับผ่านงานทะเบียนและเลือกห้อง/เลขที่ใหม่");
  await expect(card.getByRole("button", { name: "ยืนยันอัปเดตข้อมูลจริง" })).toHaveCount(0);
  await db.execute("UPDATE students SET deleted_at=UTC_TIMESTAMP() WHERE id=?", [saved.id]);
  await preview([movedRow]);
  await expect(card.getByRole("alert")).toContainText("กรุณารับกลับผ่านงานทะเบียนและเลือกห้อง/เลขที่ใหม่");
  const stale = await context.request.post(replay.url(), {
    data: replay.postDataBuffer(), headers: { "content-type": replay.headers()["content-type"], "next-action": replay.headers()["next-action"], origin: baseUrl }, timeout: 10000,
  });
  assert.ok((await stale.text()).includes("กรุณารับกลับผ่านงานทะเบียน"), "commit must recheck student lifecycle after preview");
  const [[inactive]] = await db.query("SELECT s.current_status_code,s.deleted_at,se.status,a.locked_at FROM students s JOIN student_enrollments se ON se.student_id=s.id JOIN student_accounts a ON a.student_id=s.id WHERE s.id=?", [saved.id]);
  assert.equal(inactive.current_status_code, "transferred");
  assert.equal(inactive.status, "ย้ายออก");
  assert.ok(inactive.deleted_at && inactive.locked_at);
  const [[collisionCount]] = await db.query("SELECT COUNT(*) count FROM students WHERE student_code=?", [collisionRow[3]]);
  assert.equal(Number(collisionCount.count), 0);
  const teacherPayload = Buffer.from(JSON.stringify({ accountType: "staff", userId: teacher.insertId, sessionVersion: 0, issuedAt: Date.now() })).toString("base64url");
  const denied = await context.request.post(replay.url(), {
    data: replay.postDataBuffer(),
    headers: { cookie: `ncss_session=${teacherPayload}.${createHmac("sha256", process.env.AUTH_SECRET).update(teacherPayload).digest("hex")}`, "content-type": replay.headers()["content-type"], "next-action": replay.headers()["next-action"], origin: baseUrl },
    maxRedirects: 0, timeout: 10000,
  });
  assert.ok(denied.headers()["x-action-redirect"]?.startsWith("/teacher") || denied.headers().location === "/teacher", "teachers must not invoke DMC imports directly");
  assert.deepEqual(errors, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  console.log(JSON.stringify({ viewport, previewNoWrites: "passed", create: "passed", birthDate: "passed", disadvantage: "passed", health: "passed", address: "passed", parents: "passed", completedFeedback: "passed", authoritativeUpdate: "passed", retainedStudentNumber: "passed", birthDateRevokesSession: "passed", identicalImportSkipped: "passed", classroomMovePreservesHistory: "passed", changedReasonInvalidatesPreview: "passed", duplicateCitizenId: "passed", duplicateCitizenInFile: "passed", invalidBirthDate: "passed", inactiveAdvisorBlocked: "passed", transferredReentryBlocked: "passed", deletedReentryBlocked: "passed", commitRechecksLifecycle: "passed", deniedTeacherAction: "passed" }));
} finally {
  if (fixture.codes.length) {
    const [students] = await db.query("SELECT id FROM students WHERE student_code IN (?) AND advisor_id=?", [fixture.codes, fixture.teacherId]);
    fixture.studentIds = [...new Set([...fixture.studentIds, ...students.map(row => row.id)])];
  }
  for (const id of fixture.studentIds) {
    const [parents] = await db.query("SELECT parent_id FROM student_parent_mappings WHERE student_id=?", [id]);
    await db.execute("DELETE FROM student_parent_mappings WHERE student_id=?", [id]);
    for (const parent of parents) await db.execute("DELETE FROM parents WHERE id=? AND NOT EXISTS(SELECT 1 FROM student_parent_mappings WHERE parent_id=?)", [parent.parent_id, parent.parent_id]);
    for (const table of ["student_addresses", "student_health_records", "student_status_history", "student_accounts", "student_enrollment_history", "student_enrollments"]) await db.execute(`DELETE FROM ${table} WHERE student_id=?`, [id]);
    await db.execute("DELETE FROM students WHERE id=?", [id]);
  }
  if (fixture.actorId) await db.execute("DELETE FROM audit_logs WHERE actor_user_id=?", [fixture.actorId]);
  for (const id of fixture.roomIds) {
    await db.execute("DELETE FROM classroom_advisors WHERE classroom_id=?", [id]);
    await db.execute("DELETE FROM classrooms WHERE id=?", [id]);
  }
  if (fixture.actorId) {
    await db.execute("DELETE FROM users WHERE id=?", [fixture.actorId]);
  }
  if (fixture.teacherId) {
    await db.execute("DELETE FROM teachers WHERE user_id=?", [fixture.teacherId]);
    await db.execute("DELETE FROM users WHERE id=?", [fixture.teacherId]);
  }
  // Names are unique synthetic references created by this run's real import.
  for (const reference of [...fixture.references].reverse()) await db.execute(`DELETE FROM ${reference.table} WHERE name_th=?`, [reference.name]);
  await db.end();
  await browser?.close();
  console.log("DMC_IMPORT_FIXTURE_CLEANUP=COMPLETE");
}
