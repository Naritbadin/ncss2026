import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { access, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";

import nextEnv from "@next/env";
import { chromium, expect } from "@playwright/test";
import mysql from "mysql2/promise";
import sharp from "sharp";

const runFile = promisify(execFile);
nextEnv.loadEnvConfig(process.cwd());

const baseUrl = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3102";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(baseUrl).hostname), "LOCALHOST_ONLY");
const databaseUrl = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(
  ["localhost", "127.0.0.1"].includes(databaseUrl.hostname)
    && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(databaseUrl.pathname),
  "TEST_DATABASE_REQUIRED",
);
databaseUrl.searchParams.delete("ssl-mode");

const uploadRoot = resolve(process.env.UPLOAD_ROOT || process.env.QA_UPLOAD_ROOT || "tmp/qa-profile-images/uploads");
const expectedServerRoot = resolve(process.env.UPLOAD_ROOT || "");
assert.equal(expectedServerRoot, uploadRoot, "QA server and test must share the isolated UPLOAD_ROOT");

const db = await mysql.createConnection({ uri: databaseUrl.toString(), namedPlaceholders: true });
const token = randomBytes(5).toString("hex");
const fixture = { classroomId: null, studentAccountId: null, studentId: null, userIds: [] };
const createdKeys = new Set();
let browser;

function sessionCookie(userId, sessionVersion = 0, accountType = "staff") {
  const issuedAt = Date.now();
  const payload = Buffer.from(JSON.stringify({
    accountType,
    expiresAt: issuedAt + (8 * 60 * 60 * 1000),
    issuedAt,
    remember: false,
    sessionVersion,
    userId,
  })).toString("base64url");
  return `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}`;
}

async function createStaff(role, sequence, options = {}) {
  const username = `qa_photo_${role}_${sequence}_${token}`;
  const [created] = await db.execute(
    "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย',?,?,?)",
    [username, `disabled-${randomBytes(24).toString("hex")}`, `QA${sequence}`, `Photo ${token}`, role],
  );
  const id = Number(created.insertId);
  fixture.userIds.push(id);
  await db.execute(
    `INSERT INTO teachers(
       user_id,employee_code,prefix,firstname,lastname,position_name,employment_status,
       training_starts_on,training_ends_on
     ) VALUES(?,?,'นาย',?,?,'ครู',?,?,?)`,
    [
      id,
      `QPI${sequence}${token}`,
      `QA${sequence}`,
      `Photo ${token}`,
      options.employmentStatus || "ปฏิบัติงาน",
      role === "trainee" ? (options.trainingStartsOn || "2020-01-01") : null,
      role === "trainee" ? (options.trainingEndsOn || "2099-12-31") : null,
    ],
  );
  return { id, username };
}

function requestOptions(user, accountType = "staff") {
  return { headers: { cookie: `ncss_session=${sessionCookie(user.id, 0, accountType)}` } };
}

async function uploadAs(context, user, path, bytes, mimeType = "image/png", name = "profile.png") {
  return context.request.post(`${baseUrl}${path}`, {
    ...requestOptions(user),
    multipart: { image: { buffer: bytes, mimeType, name } },
  });
}

async function rowImage(table, idColumn, id) {
  const [[row]] = await db.execute(
    `SELECT profile_image_key,profile_image_mime_type,profile_image_bytes,
            profile_image_width,profile_image_height,profile_image_uploaded_by_user_id,
            profile_image_legacy_hidden
     FROM ${table} WHERE ${idColumn}=?`,
    [id],
  );
  return row;
}

async function exists(path) {
  return access(path).then(() => true, () => false);
}

try {
  await rm(uploadRoot, { force: true, recursive: true });
  await mkdir(uploadRoot, { recursive: true });

  const [[year]] = await db.query("SELECT id,starts_on FROM academic_years WHERE is_active=TRUE LIMIT 1");
  assert.ok(year, "TEST_ACTIVE_YEAR_REQUIRED");
  const admin = await createStaff("admin", 1);
  const executive = await createStaff("executive", 2);
  const advisor = await createStaff("teacher", 3);
  const trainee = await createStaff("trainee", 4);
  const outside = await createStaff("teacher", 5);
  const inactive = await createStaff("teacher", 6, { employmentStatus: "ย้ายออก" });
  const expiredTrainee = await createStaff("trainee", 7, {
    trainingEndsOn: "2020-12-31",
    trainingStartsOn: "2020-01-01",
  });

  const [room] = await db.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',97,'ม.1/97')",
    [year.id],
  );
  fixture.classroomId = Number(room.insertId);
  await db.execute(
    "INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary) VALUES(?,?,TRUE),(?,?,FALSE)",
    [fixture.classroomId, advisor.id, fixture.classroomId, trainee.id],
  );
  const studentCode = `QP${token}`.slice(0, 15);
  const [student] = await db.execute(
    `INSERT INTO students(
       student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code
     ) VALUES(?,'เด็กชาย','QA','Profile','ม.1',97,?,'กำลังศึกษา','studying')`,
    [studentCode, advisor.id],
  );
  fixture.studentId = Number(student.insertId);
  await db.execute(
    "INSERT INTO student_enrollments(student_id,academic_year_id,classroom_id,student_number,status,enrolled_at) VALUES(?,?,?,?, 'กำลังศึกษา',?)",
    [fixture.studentId, year.id, fixture.classroomId, 97, year.starts_on],
  );
  const [studentAccount] = await db.execute(
    "INSERT INTO student_accounts(student_id,username,password_hash,force_password_change) VALUES(?,?,?,FALSE)",
    [fixture.studentId, studentCode, `disabled-${randomBytes(24).toString("hex")}`],
  );
  fixture.studentAccountId = Number(studentAccount.insertId);

  const pngA = await sharp({ create: { background: "#2563eb", channels: 4, height: 64, width: 96 } }).png().toBuffer();
  const pngB = await sharp({ create: { background: "#16a34a", channels: 4, height: 96, width: 64 } }).png().toBuffer();
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { height: 900, width: 1440 } });

  const health = await context.request.get(`${baseUrl}/api/health`);
  assert.equal(health.status(), 200);
  assert.equal((await health.json()).storage, "ready", "isolated upload storage must be healthy");

  const anonymous = await uploadAs(context, { id: 999999999 }, `/api/profile-images/students/${fixture.studentId}`, pngA);
  assert.equal(anonymous.status(), 404, "unknown sessions cannot upload photos");
  const invalid = await uploadAs(context, admin, `/api/profile-images/students/${fixture.studentId}`, Buffer.from("not an image"));
  assert.equal(invalid.status(), 415, "invalid image bytes are rejected");
  const mismatch = await uploadAs(context, admin, `/api/profile-images/students/${fixture.studentId}`, pngA, "image/jpeg", "mismatch.jpg");
  assert.equal(mismatch.status(), 415, "declared MIME must match the image signature");
  const oversized = await uploadAs(
    context,
    admin,
    `/api/profile-images/students/${fixture.studentId}`,
    Buffer.alloc((5 * 1024 * 1024) + 1, 0x61),
  );
  assert.equal(oversized.status(), 413, "photos over 5 MB are rejected");

  for (const [label, actor, expected] of [
    ["executive", executive, 403],
    ["outside teacher", outside, 403],
    ["inactive teacher", inactive, 403],
    ["expired trainee", expiredTrainee, 403],
  ]) {
    const response = await uploadAs(context, actor, `/api/profile-images/students/${fixture.studentId}`, pngA);
    assert.equal(response.status(), expected, `${label} cannot change this student photo`);
  }

  for (const [label, actor] of [["advisor", advisor], ["active trainee advisor", trainee]]) {
    const response = await uploadAs(context, actor, `/api/profile-images/students/${fixture.studentId}`, pngA);
    assert.equal(response.status(), 200, `${label} can change an advisee photo`);
    const saved = await rowImage("students", "id", fixture.studentId);
    createdKeys.add(saved.profile_image_key);
  }

  const firstAdminUpload = await uploadAs(context, admin, `/api/profile-images/students/${fixture.studentId}`, pngA);
  assert.equal(firstAdminUpload.status(), 200);
  const firstStudentImage = await rowImage("students", "id", fixture.studentId);
  createdKeys.add(firstStudentImage.profile_image_key);
  assert.equal(firstStudentImage.profile_image_mime_type, "image/webp");
  assert.equal(Number(firstStudentImage.profile_image_width), 480);
  assert.equal(Number(firstStudentImage.profile_image_height), 480);
  assert.equal(Number(firstStudentImage.profile_image_uploaded_by_user_id), admin.id);
  assert.ok(Number(firstStudentImage.profile_image_bytes) > 0);
  const firstStudentPath = join(uploadRoot, firstStudentImage.profile_image_key);
  assert.equal((await stat(firstStudentPath)).size, Number(firstStudentImage.profile_image_bytes));
  assert.equal((await sharp(await readFile(firstStudentPath)).metadata()).format, "webp");

  const staffContext = await browser.newContext({ viewport: { height: 900, width: 1440 } });
  await staffContext.addCookies([{ name: "ncss_session", url: baseUrl, value: sessionCookie(outside.id) }]);
  const page = await staffContext.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(`${baseUrl}/account/profile`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "เปลี่ยนรูป" }).click();
  await page.locator('input[type="file"]').setInputFiles({ buffer: pngB, mimeType: "image/png", name: "self.png" });
  await expect(page.getByRole("button", { name: "บันทึกรูป" })).toBeEnabled();
  await page.getByRole("button", { name: "บันทึกรูป" }).click();
  await expect(page.getByRole("status")).toContainText("บันทึกรูปใหม่เรียบร้อยแล้ว");
  assert.deepEqual(pageErrors, []);
  const selfImage = await rowImage("teachers", "user_id", outside.id);
  createdKeys.add(selfImage.profile_image_key);
  assert.equal(Number(selfImage.profile_image_uploaded_by_user_id), outside.id);

  const otherStaffDenied = await uploadAs(context, advisor, `/api/profile-images/staff/${outside.id}`, pngA);
  assert.equal(otherStaffDenied.status(), 403, "teachers cannot replace another staff member's photo");
  const executiveSelfDenied = await uploadAs(context, executive, `/api/profile-images/staff/${executive.id}`, pngA);
  assert.equal(executiveSelfDenied.status(), 403, "executives cannot replace their own photo under the approved policy");
  const adminStaffUpload = await uploadAs(context, admin, `/api/profile-images/staff/${outside.id}`, pngA);
  assert.equal(adminStaffUpload.status(), 200, "admins can replace staff photos");
  const adminStaffImage = await rowImage("teachers", "user_id", outside.id);
  createdKeys.add(adminStaffImage.profile_image_key);
  assert.equal(await exists(join(uploadRoot, selfImage.profile_image_key)), false, "replacement removes the previous file");

  const oldKey = firstStudentImage.profile_image_key;
  const replacement = await uploadAs(context, admin, `/api/profile-images/students/${fixture.studentId}`, pngB);
  assert.equal(replacement.status(), 200);
  const replacedStudentImage = await rowImage("students", "id", fixture.studentId);
  createdKeys.add(replacedStudentImage.profile_image_key);
  assert.notEqual(replacedStudentImage.profile_image_key, oldKey);
  assert.equal(await exists(firstStudentPath), false, "student replacement removes the old file");

  const served = await context.request.get(`${baseUrl}/profile-images/students/${studentCode}.webp`, requestOptions(admin));
  assert.equal(served.status(), 200);
  assert.equal(served.headers()["content-type"], "image/webp");
  assert.match(served.headers()["cache-control"], /private/);
  assert.equal(served.headers()["x-content-type-options"], "nosniff");
  assert.equal((await sharp(await served.body()).metadata()).format, "webp");
  const anonymousRead = await context.request.get(`${baseUrl}/profile-images/students/${studentCode}.webp`);
  assert.equal(anonymousRead.status(), 401);
  const studentRead = await context.request.get(
    `${baseUrl}/profile-images/students/${studentCode}.webp`,
    requestOptions({ id: fixture.studentAccountId }, "student"),
  );
  assert.equal(studentRead.status(), 200, "students can read their own photo");
  const studentCannotReadStaff = await context.request.get(
    `${baseUrl}/profile-images/staff/${outside.username}.webp`,
    requestOptions({ id: fixture.studentAccountId }, "student"),
  );
  assert.equal(studentCannotReadStaff.status(), 404, "students cannot read staff photos");

  const auditEnvironment = {
    ...process.env,
    DATABASE_URL: databaseUrl.toString(),
    UPLOAD_ROOT: uploadRoot,
  };
  const cleanAudit = await runFile(process.execPath, ["scripts/audit-profile-image-storage.mjs"], { env: auditEnvironment });
  const cleanResult = JSON.parse(cleanAudit.stdout);
  assert.deepEqual(cleanResult.missing, []);
  assert.deepEqual(cleanResult.orphaned, []);
  const orphanKey = "students/999999-0123456789abcdef0123456789abcdef.webp";
  await mkdir(join(uploadRoot, "students"), { recursive: true });
  await writeFile(join(uploadRoot, orphanKey), pngA);
  await assert.rejects(
    runFile(process.execPath, ["scripts/audit-profile-image-storage.mjs"], { env: auditEnvironment }),
    (cause) => cause.code === 1 && cause.stdout.includes(orphanKey),
    "storage audit must identify orphan files",
  );
  await rm(join(uploadRoot, orphanKey), { force: true });

  const deleteResponse = await context.request.delete(
    `${baseUrl}/api/profile-images/students/${fixture.studentId}`,
    requestOptions(admin),
  );
  assert.equal(deleteResponse.status(), 200);
  const deletedStudentImage = await rowImage("students", "id", fixture.studentId);
  assert.equal(deletedStudentImage.profile_image_key, null);
  assert.equal(Number(deletedStudentImage.profile_image_legacy_hidden), 1);
  assert.equal(await exists(join(uploadRoot, replacedStudentImage.profile_image_key)), false);
  const fallback = await context.request.get(`${baseUrl}/profile-images/students/${studentCode}.webp`, requestOptions(admin));
  assert.equal(fallback.status(), 200);
  assert.equal(fallback.headers()["content-type"], "image/svg+xml");

  const [[auditCounts]] = await db.query(
    `SELECT
       SUM(action='update_profile_image') updates,
       SUM(action='delete_profile_image') deletes
     FROM audit_logs
     WHERE actor_user_id IN (?) AND entity_table IN ('students','teachers')`,
    [fixture.userIds],
  );
  assert.ok(Number(auditCounts.updates) >= 6, "every successful change is audited");
  assert.equal(Number(auditCounts.deletes), 1, "deletion is audited");

  console.log(JSON.stringify({
    auditTrail: "passed",
    fileValidation: "passed",
    fixtureDatabase: "isolated_test",
    isolatedStorage: uploadRoot,
    orphanAudit: "passed",
    permissions: "passed",
    replacementCleanup: "passed",
    storageHealth: "ready",
    uiSelfUpload: "passed",
    uploadDeleteServe: "passed",
  }));
} finally {
  await browser?.close();
  if (fixture.userIds.length) {
    await db.query("DELETE FROM upload_cleanup_jobs WHERE requested_by_user_id IN (?)", [fixture.userIds]);
    await db.query("DELETE FROM audit_logs WHERE actor_user_id IN (?) AND entity_table IN ('students','teachers')", [fixture.userIds]);
  }
  if (fixture.studentAccountId) await db.execute("DELETE FROM student_accounts WHERE id=?", [fixture.studentAccountId]);
  if (fixture.studentId) {
    await db.execute("DELETE FROM student_enrollments WHERE student_id=?", [fixture.studentId]);
    await db.execute("DELETE FROM students WHERE id=?", [fixture.studentId]);
  }
  if (fixture.classroomId) {
    await db.execute("DELETE FROM classroom_advisors WHERE classroom_id=?", [fixture.classroomId]);
    await db.execute("DELETE FROM classrooms WHERE id=?", [fixture.classroomId]);
  }
  if (fixture.userIds.length) {
    await db.query("DELETE FROM teachers WHERE user_id IN (?)", [fixture.userIds]);
    await db.query("DELETE FROM users WHERE id IN (?)", [fixture.userIds]);
  }
  await db.end();
  await rm(uploadRoot, { force: true, recursive: true });
  await mkdir(uploadRoot, { recursive: true });
  console.log(JSON.stringify({ profileImageFixtureCleanup: "complete" }));
}
