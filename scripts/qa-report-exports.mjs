import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";

import nextEnv from "@next/env";
import { chromium } from "@playwright/test";
import mysql from "mysql2/promise";
import { PDFDocument } from "pdf-lib";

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

const db = await mysql.createConnection({ uri: databaseUrl.toString(), namedPlaceholders: true });
const token = randomBytes(5).toString("hex");
const fixture = { userIds: [], teacherUserIds: [] };
const pdfPath = `tmp/pdfs/report-exports-staff-day-${token}.pdf`;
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
  const signature = createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex");
  return `${payload}.${signature}`;
}

async function createStaffUser(role, sequence, withTeacher = false) {
  const [created] = await db.execute(
    "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย',?,?,?)",
    [
      `qa_report_${role}_${sequence}_${token}`,
      `disabled-${randomBytes(24).toString("hex")}`,
      `QA${String(sequence).padStart(2, "0")}`,
      `Report ${token}`,
      role,
    ],
  );
  const userId = Number(created.insertId);
  fixture.userIds.push(userId);
  if (withTeacher) {
    await db.execute(
      "INSERT INTO teachers(user_id,employee_code,prefix,firstname,lastname,position_name,employment_status,training_starts_on,training_ends_on) VALUES(?,?,'นาย',?,?,'ครู','ปฏิบัติงาน','2020-01-01','2099-12-31')",
      [userId, `QRE${sequence}${token}`, `QA${String(sequence).padStart(2, "0")}`, `Report ${token}`],
    );
    fixture.teacherUserIds.push(userId);
  }
  return userId;
}

async function requestAs(context, userId, path) {
  return context.request.get(`${baseUrl}${path}`, {
    headers: { cookie: `ncss_session=${sessionCookie(userId)}` },
    maxRedirects: 0,
  });
}

try {
  const reportDate = "2098-09-15";
  const [[baseline]] = await db.query(
    `SELECT COUNT(*) total
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
     WHERE u.role IN ('teacher','admin','trainee')
       AND u.deleted_at IS NULL
       AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
       AND (u.role<>'trainee' OR (t.training_starts_on<=? AND t.training_ends_on>=?))`,
    [reportDate, reportDate],
  );
  const baselineCount = Number(baseline.total);
  let addedRosterCount = ((27 - (baselineCount % 25)) + 25) % 25 || 25;
  if (addedRosterCount < 3) addedRosterCount += 25;

  const adminId = await createStaffUser("admin", 1);
  const executiveId = await createStaffUser("executive", 2);
  const teacherId = await createStaffUser("teacher", 3, true);
  const traineeId = await createStaffUser("trainee", 4, true);
  for (let index = 0; index < addedRosterCount - 3; index += 1) {
    await createStaffUser("teacher", index + 10, true);
  }
  await db.execute(
    "INSERT INTO teacher_attendance(attendance_date,teacher_id,time_in,status) VALUES(?,?,?,'มาปฏิบัติงาน'),(?,?,?,'มาปฏิบัติงาน')",
    [reportDate, traineeId, "07:10:00", reportDate, teacherId, "08:30:00"],
  );

  const [[roster]] = await db.query(
    `SELECT COUNT(*) total
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
     WHERE u.role IN ('teacher','admin','trainee')
       AND u.deleted_at IS NULL
       AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
       AND (u.role<>'trainee' OR (t.training_starts_on<=? AND t.training_ends_on>=?))`,
    [reportDate, reportDate],
  );
  const expectedRows = Number(roster.total);
  assert.equal(expectedRows % 25, 2, "fixture must leave exactly two populated rows on the final PDF page");

  browser = await chromium.launch();
  const context = await browser.newContext();

  for (const userId of [adminId, executiveId]) {
    const response = await requestAs(context, userId, `/reports/pdf/staff-attendance-day?date=${reportDate}`);
    assert.equal(response.status(), 200, "admin and executive can download the school-wide staff PDF");
    assert.match(response.headers()["content-type"], /application\/pdf/);
    if (userId === adminId) {
      const bytes = await response.body();
      assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
      await mkdir("tmp/pdfs", { recursive: true });
      await writeFile(pdfPath, bytes);
      const pdf = await PDFDocument.load(bytes);
      assert.equal(pdf.getPageCount(), Math.ceil(expectedRows / 25), "PDF page count follows the 25-row layout");
    }
    for (const path of [
      `/reports/pdf/staff-attendance-month?month=${reportDate.slice(0, 7)}`,
      `/reports/pdf/staff-attendance-personal?month=${reportDate.slice(0, 7)}&userId=${teacherId}`,
    ]) {
      const extraPdf = await requestAs(context, userId, path);
      assert.equal(extraPdf.status(), 200, "admin and executive can download monthly and personal staff PDFs");
      assert.match(extraPdf.headers()["content-type"], /application\/pdf/);
      assert.equal((await extraPdf.body()).subarray(0, 5).toString(), "%PDF-");
    }
  }

  for (const [role, userId, expectedLocation] of [
    ["teacher", teacherId, "/teacher"],
    ["trainee", traineeId, "/teacher"],
  ]) {
    const response = await requestAs(context, userId, `/reports/pdf/staff-attendance-day?date=${reportDate}`);
    assert.equal(response.status(), 307, `${role} cannot download the school-wide staff PDF`);
    assert.equal(new URL(response.headers().location, baseUrl).pathname, expectedLocation);
    const personal = await requestAs(
      context,
      userId,
      `/reports/pdf/staff-attendance-personal?month=${reportDate.slice(0, 7)}&userId=${userId}`,
    );
    assert.equal(personal.status(), 200, `${role} can download their own personal PDF`);
    const anotherPerson = await requestAs(
      context,
      userId,
      `/reports/pdf/staff-attendance-personal?month=${reportDate.slice(0, 7)}&userId=${adminId}`,
    );
    assert.equal(anotherPerson.status(), 404, `${role} cannot download another person's personal PDF`);
    const monthlySchoolPdf = await requestAs(context, userId, `/reports/pdf/staff-attendance-month?month=${reportDate.slice(0, 7)}`);
    assert.equal(monthlySchoolPdf.status(), 307, `${role} cannot download the school-wide monthly PDF`);
  }

  const adminCsv = await requestAs(context, adminId, `/reports/export/staff-attendance.csv?view=daily&date=${reportDate}`);
  assert.equal(adminCsv.status(), 200);
  const adminCsvBytes = await adminCsv.body();
  assert.deepEqual([...adminCsvBytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], "CSV must include a UTF-8 BOM");
  const adminCsvText = adminCsvBytes.toString("utf8").replace(/^\ufeff/, "");
  assert.ok(adminCsvText.startsWith('"fullname",'), "CSV must include the expected header");
  assert.ok(adminCsvText.includes(`Report ${token}`), "school-wide CSV includes the report fixture roster");
  assert.ok(
    adminCsvText.indexOf(`QA04 Report ${token}`) < adminCsvText.indexOf(`QA03 Report ${token}`),
    "school-wide CSV orders the earlier check-in before the later check-in",
  );

  for (const [role, userId] of [["teacher", teacherId], ["trainee", traineeId]]) {
    const response = await requestAs(context, userId, `/reports/export/staff-attendance.csv?view=daily&date=${reportDate}`);
    assert.equal(response.status(), 200, `${role} can download their own attendance CSV`);
    const csv = await response.text();
    assert.ok(csv.includes(`Report ${token}`));
    assert.equal(csv.split(`Report ${token}`).length - 1, 1, `${role} CSV is scoped to one person`);
  }

  console.log(JSON.stringify({
    csvPermissions: "passed",
    expectedRows,
    fixtureDatabase: "isolated_test",
    pdfPages: Math.ceil(expectedRows / 25),
    pdfRoutes: 3,
    pdfPath,
    staffPdfPermissions: "passed",
  }));
} finally {
  await browser?.close();
  if (fixture.userIds.length) {
    await db.query(`DELETE FROM teacher_attendance WHERE teacher_id IN (${fixture.userIds.map(() => "?").join(",")})`, fixture.userIds);
  }
  if (fixture.teacherUserIds.length) {
    await db.query(`DELETE FROM teachers WHERE user_id IN (${fixture.teacherUserIds.map(() => "?").join(",")})`, fixture.teacherUserIds);
  }
  if (fixture.userIds.length) {
    await db.query(`DELETE FROM users WHERE id IN (${fixture.userIds.map(() => "?").join(",")})`, fixture.userIds);
  }
  await db.end();
  await rm(pdfPath, { force: true });
  console.log(JSON.stringify({ reportExportFixtureCleanup: "complete" }));
}
