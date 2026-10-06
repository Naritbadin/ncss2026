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
const token = randomBytes(5).toString("hex");
const usernames = ["owner", "collision", "second", "trainee", "denied"].map(kind => `qa_staff_${kind}_${token}`);
const positionName = `QA CSV Position ${token}`;
const departmentName = `QA CSV Department ${token}`;
let actorId;
let browser;
try {
  const [actor] = await db.execute("INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Staff CSV','admin')", [`qa_staff_actor_${token}`, `disabled-${token}`]);
  actorId = actor.insertId;
  const session = userId => {
    const payload = Buffer.from(JSON.stringify({ accountType: "staff", userId, sessionVersion: 0, issuedAt: Date.now() })).toString("base64url");
    return `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}`;
  };
  browser = await chromium.launch();
  const viewport = process.env.QA_MOBILE === "1" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const context = await browser.newContext({ viewport });
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(actorId) }]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("dialog", dialog => dialog.accept());
  await page.goto(`${baseUrl}/admin/import-export`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText(`qa_staff_actor_${token}`, { exact: true })).toBeVisible();
  const card = page.locator(".panel-surface").filter({ has: page.locator("#import-staff-source") });
  const form = card.locator("#import-staff-source");
  const headers = "employee_code,username,role,prefix,firstname,lastname,position_name,department_name,employment_type";
  const row = (index = 0, firstname = "บุคลากรใหม่") => `QAS${index}${token},${usernames[index]},teacher,นาย,${firstname},ทดสอบ,${positionName},${departmentName},civil_servant`;
  async function preview(input) {
    await form.locator('[name="csv"]').fill(input);
    await form.locator('[name="reason"]').fill("QA CSV บุคลากรในฐานทดสอบเท่านั้น");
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
  async function blocked(text) {
    await expect(card.getByRole("alert")).toContainText(text);
    await expect(card.getByRole("button", { name: "ยืนยันนำเข้าข้อมูลจริง" })).toHaveCount(0);
  }
  const citizenId = `9${(BigInt(`0x${randomBytes(6).toString("hex")}`) % 1000000000000n).toString().padStart(12, "0")}`;
  await preview(`${headers},citizen_id,birth_date,phone_number\n${row()},${citizenId},2530-02-09,0812345678`);
  await expect(card.getByRole("button", { name: "ยืนยันนำเข้าข้อมูลจริง" })).toBeVisible();
  const [[before]] = await db.query("SELECT COUNT(*) count FROM users WHERE username=?", [usernames[0]]);
  assert.equal(Number(before.count), 0);
  for (const [table, name] of [["staff_positions", positionName], ["staff_departments", departmentName]]) {
    const [[catalog]] = await db.query(`SELECT COUNT(*) count FROM ${table} WHERE name_th=?`, [name]);
    assert.equal(Number(catalog.count), 0, "preview must not create catalogs");
  }
  await commit();
  const [[saved]] = await db.query("SELECT u.id,u.password_hash,u.session_version,t.id teacher_id,t.prefix_id,t.citizen_id,DATE_FORMAT(t.birth_date,'%Y-%m-%d') birth_date,t.phone_number,t.position_id,t.primary_department_id FROM users u JOIN teachers t ON t.user_id=u.id WHERE u.username=?", [usernames[0]]);
  assert.ok(saved?.position_id && saved.primary_department_id);
  assert.ok(saved.prefix_id, "new CSV records must link their recognized prefix");
  assert.equal(saved.birth_date, "1987-02-09");
  assert.equal(saved.citizen_id, citizenId);
  const [[history]] = await db.query("SELECT COUNT(*) count FROM staff_employment_history WHERE teacher_id=?", [saved.teacher_id]);
  assert.equal(Number(history.count), 1);
  await preview(`${headers}\n${row(0, "แก้ไขชื่อ")}`);
  const replay = await commit();
  const [[updated]] = await db.query("SELECT u.id,u.password_hash,u.session_version,t.firstname,t.phone_number,t.citizen_id,DATE_FORMAT(t.birth_date,'%Y-%m-%d') birth_date FROM users u JOIN teachers t ON t.user_id=u.id WHERE u.username=?", [usernames[0]]);
  assert.equal(updated.id, saved.id);
  assert.equal(updated.firstname, "แก้ไขชื่อ");
  assert.equal(updated.password_hash, saved.password_hash, "updating CSV must preserve password");
  assert.equal(updated.session_version, saved.session_version, "name edits must not revoke sessions");
  assert.equal(updated.phone_number, "0812345678", "omitted optional columns must preserve data");
  assert.equal(updated.birth_date, "1987-02-09");
  assert.equal(updated.citizen_id, citizenId);
  console.log("STAFF_CSV_CREATE_UPDATE=PASSED");
  await preview(`${headers},citizen_id\n${row(1)},${citizenId}`);
  await blocked("เลขประจำตัวประชาชนซ้ำ");
  // Replay an approved preview after identity data changes: commit must recheck ownership.
  const staleHeaders = `${headers},citizen_id`;
  const unusedCitizenId = `8${citizenId.slice(1)}`;
  await preview(`${staleHeaders}\n${row(1)},${unusedCitizenId}`);
  await expect(card.getByRole("button", { name: "ยืนยันนำเข้าข้อมูลจริง" })).toBeVisible();
  await db.execute("UPDATE teachers SET citizen_id=? WHERE id=?", [unusedCitizenId, saved.teacher_id]);
  await Promise.all([
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    card.getByRole("button", { name: "ยืนยันนำเข้าข้อมูลจริง" }).click(),
  ]);
  await blocked("เลขประจำตัวประชาชนซ้ำ");
  await db.execute("UPDATE teachers SET citizen_id=? WHERE id=?", [citizenId, saved.teacher_id]);
  const [[noCollision]] = await db.query("SELECT COUNT(*) count FROM users WHERE username=?", [usernames[1]]);
  assert.equal(Number(noCollision.count), 0, "failed import must roll back new account");
  await preview(`${staleHeaders}\n${row(1)},${unusedCitizenId}\n${row(2)},${unusedCitizenId}`);
  await blocked("เลขประจำตัวประชาชนซ้ำในไฟล์เดียวกัน");
  await preview(`${headers}\n${row()}\n${row(1).replace(usernames[1], usernames[0])}`);
  await blocked("username ซ้ำในไฟล์เดียวกัน");
  await preview(`${headers}\n${row()}\n${row(1).replace(`QAS1${token}`, `QAS0${token}`)}`);
  await blocked("employee_code ซ้ำในไฟล์เดียวกัน");
  await preview(`${headers}\n${row()}\n${row(1)}`);
  await commit();
  await preview(`${headers}\n${row(1).replace(usernames[1], usernames[0])}`);
  await blocked("username และ employee_code ไปตรงกับคนละบัญชี");
  await preview(`${headers},citizen_id\n${row()},${citizenId}`);
  await commit();
  // Distinct CSV keys can still resolve to the same stored account.
  await preview(`${headers}\n${row(0).replace(`QAS0${token}`, `QAS2${token}`)}\n${row(2).replace(`QAS2${token}`, `QAS0${token}`)}`);
  await blocked("หลายแถวตรงกับบัญชีบุคลากรเดียวกัน");
  const traineeRow = `QAS3${token},${usernames[3]},trainee,นางสาว,ผู้ฝึกสอน,ทดสอบ,นักศึกษาฝึกสอน,${departmentName},temporary_employee`;
  await preview(`${headers}\n${traineeRow}`);
  await blocked("นักศึกษาฝึกสอนต้องมีวันเริ่มและวันสิ้นสุดฝึกสอนที่ถูกต้อง");
  await preview(`${headers},training_starts_on,training_ends_on\n${traineeRow},2026-10-01,2026-09-01`);
  await blocked("นักศึกษาฝึกสอนต้องมีวันเริ่มและวันสิ้นสุดฝึกสอนที่ถูกต้อง");
  await preview(`${headers},training_starts_on,training_ends_on\n${traineeRow.replace("temporary_employee", "civil_servant")},2026-09-01,2027-03-31`);
  await blocked("นักศึกษาฝึกสอนต้องใช้ employment_type เป็น temporary_employee");
  await preview(`${headers},training_starts_on,training_ends_on\n${traineeRow.replace("นักศึกษาฝึกสอน,", `${positionName},`)},2026-09-01,2027-03-31`);
  await blocked("role trainee ต้องใช้ตำแหน่ง นักศึกษาฝึกสอน");
  await preview(`${headers},training_starts_on,training_ends_on\n${traineeRow},2026-09-01,2027-03-31`);
  await commit();
  const [[trainee]] = await db.query("SELECT u.id,u.role,u.password_hash,u.session_version,t.employment_type,DATE_FORMAT(t.training_starts_on,'%Y-%m-%d') starts_on,DATE_FORMAT(t.training_ends_on,'%Y-%m-%d') ends_on FROM users u JOIN teachers t ON t.user_id=u.id WHERE u.username=?", [usernames[3]]);
  assert.equal(trainee.role, "trainee");
  assert.equal(trainee.employment_type, "temporary_employee");
  assert.equal(trainee.starts_on, "2026-09-01");
  assert.equal(trainee.ends_on, "2027-03-31");
  await preview(`${headers}\n${row(3, "ครูหลังฝึกสอน")}`);
  await commit();
  const [[roleChanged]] = await db.query("SELECT u.role,u.password_hash,u.session_version,t.training_starts_on,t.training_ends_on FROM users u JOIN teachers t ON t.user_id=u.id WHERE u.id=?", [trainee.id]);
  assert.equal(roleChanged.role, "teacher");
  assert.equal(roleChanged.password_hash, trainee.password_hash);
  assert.equal(Number(roleChanged.session_version), Number(trainee.session_version) + 1);
  assert.equal(roleChanged.training_starts_on, null);
  assert.equal(roleChanged.training_ends_on, null);
  const [prefixes] = await db.query("SELECT id,name_th FROM ref_prefixes WHERE is_active=TRUE AND person_type IN ('staff','all') AND name_th IN ('นาย','นางสาว')");
  const malePrefixes = prefixes.filter(prefix => prefix.name_th === "นาย");
  const femalePrefixes = prefixes.filter(prefix => prefix.name_th === "นางสาว");
  assert.equal(malePrefixes.length, 1, "TEST_UNIQUE_STAFF_PREFIX_REQUIRED");
  assert.equal(femalePrefixes.length, 1, "TEST_UNIQUE_STAFF_PREFIX_REQUIRED");
  await db.execute("UPDATE teachers SET prefix_id=? WHERE id=?", [malePrefixes[0].id, saved.teacher_id]);
  await preview(`${headers}\n${row().replace(",นาย,", ",นางสาว,")}`);
  await commit();
  const profilePage = await context.newPage();
  profilePage.on("pageerror", error => errors.push(error.message));
  await profilePage.goto(`${baseUrl}/people/staff/${saved.id}#staff-profile-form`, { waitUntil: "domcontentloaded" });
  await expect(profilePage.locator('[name="prefixId"]')).toHaveValue(String(femalePrefixes[0].id));
  await profilePage.close();
  const download = await context.request.get(`${baseUrl}/admin/import-export/staff.csv`);
  assert.equal(download.status(), 200);
  assert.ok(download.headers()["content-type"].includes("text/csv"));
  assert.ok(download.headers()["cache-control"].includes("no-store"));
  const exported = parseCsv(await download.text()).filter(person => person.username === usernames[0]);
  assert.equal(exported.length, 1);
  assert.equal(exported[0].prefix, "นางสาว");
  assert.equal(exported[0].birth_date, "1987-02-09");
  assert.equal(exported[0].citizen_id, citizenId);
  await preview(`${headers}\n${row().replace(",นาย,", ",ทดสอบQA,")}`);
  await commit();
  const [[unmatchedPrefix]] = await db.query("SELECT prefix,prefix_id FROM teachers WHERE id=?", [saved.teacher_id]);
  assert.equal(unmatchedPrefix.prefix, "ทดสอบQA");
  assert.equal(unmatchedPrefix.prefix_id, null, "unknown legacy text must not retain a conflicting prefix link");
  await db.execute("UPDATE teachers SET employment_status='ย้ายออก',retire_date='2026-09-01' WHERE id=?", [saved.teacher_id]);
  await preview(`${headers}\n${row()}`);
  await commit();
  const [[inactive]] = await db.query("SELECT employment_status,DATE_FORMAT(retire_date,'%Y-%m-%d') retire_date FROM teachers WHERE id=?", [saved.teacher_id]);
  assert.equal(inactive.employment_status, "ย้ายออก", "CSV must not silently reactivate inactive staff");
  assert.equal(inactive.retire_date, "2026-09-01");
  const [deniedActor] = await db.execute("INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Denied','teacher')", [usernames[4], `disabled-${token}`]);
  const denied = await context.request.post(replay.url(), {
    data: replay.postDataBuffer(),
    headers: { cookie: `ncss_session=${session(deniedActor.insertId)}`, "content-type": replay.headers()["content-type"], "next-action": replay.headers()["next-action"], origin: baseUrl },
    maxRedirects: 0, timeout: 10000,
  });
  assert.ok(denied.headers()["x-action-redirect"]?.startsWith("/teacher") || denied.headers().location === "/teacher");
  const deniedExport = await context.request.get(`${baseUrl}/admin/import-export/staff.csv`, {
    headers: { cookie: `ncss_session=${session(deniedActor.insertId)}` }, maxRedirects: 0,
  });
  assert.ok([303, 307].includes(deniedExport.status()));
  assert.equal(new URL(deniedExport.headers().location, baseUrl).pathname, "/teacher");
  assert.deepEqual(errors, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  console.log(JSON.stringify({ viewport, previewNoWrites: "passed", createAndCatalogs: "passed", buddhistBirthDate: "passed", updateWithoutDuplicate: "passed", passwordPreserved: "passed", omittedColumnsPreserved: "passed", duplicateCitizenId: "passed", commitRechecksIdentity: "passed", duplicateCitizenInFile: "passed", duplicateUsernameAndCode: "passed", conflictingKeys: "passed", ownCitizenId: "passed", duplicateResolvedAccount: "passed", traineeValidation: "passed", traineePlacement: "passed", roleChangeRevokesSession: "passed", prefixFormConsistency: "passed", staffExport: "passed", inactivePreserved: "passed", deniedTeacherAction: "passed", deniedTeacherExport: "passed" }));
} finally {
  const [users] = await db.query("SELECT id FROM users WHERE username IN (?)", [usernames]);
  const ids = users.map(user => user.id);
  if (ids.length) {
    await db.query("DELETE FROM staff_employment_history WHERE teacher_id IN (SELECT id FROM teachers WHERE user_id IN (?))", [ids]);
    await db.query("DELETE FROM teacher_department_memberships WHERE teacher_id IN (SELECT id FROM teachers WHERE user_id IN (?))", [ids]);
    await db.query("DELETE FROM audit_logs WHERE actor_user_id IN (?)", [ids]);
    await db.query("DELETE FROM teachers WHERE user_id IN (?)", [ids]);
    await db.query("DELETE FROM users WHERE id IN (?)", [ids]);
  }
  if (actorId) {
    await db.execute("DELETE FROM audit_logs WHERE actor_user_id=?", [actorId]);
    await db.execute("DELETE FROM users WHERE id=?", [actorId]);
  }
  await db.execute("DELETE FROM staff_positions WHERE name_th=?", [positionName]);
  await db.execute("DELETE FROM staff_departments WHERE name_th=?", [departmentName]);
  const [[remaining]] = await db.query("SELECT COUNT(*) count FROM users WHERE username IN (?)", [[...usernames, `qa_staff_actor_${token}`]]);
  assert.equal(Number(remaining.count), 0, "staff fixture accounts must be removed");
  await db.end();
  await browser?.close();
  console.log("STAFF_CSV_FIXTURE_CLEANUP=COMPLETE");
}
