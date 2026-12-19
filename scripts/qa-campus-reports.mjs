// M5 foundation: local read-only checks; never submit business actions.
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());
const base = process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3102";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "LOCALHOST_ONLY");
const database = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(["127.0.0.1", "localhost"].includes(database.hostname), "TEST_TUNNEL_REQUIRED");
assert.match(database.pathname, /^\/ncss2026(?:_[a-z0-9]+)*_test$/, "TEST_DATABASE_REQUIRED");
database.searchParams.delete("ssl-mode");
assert.ok(process.env.AUTH_SECRET);
const pool = mysql.createPool({ uri: database.toString(), connectionLimit: 1 });
const directory = join(tmpdir(), "ncss-campus-m5", new Date().toISOString().replace(/[:.]/g, "-"));
mkdirSync(directory, { recursive: true });
console.log(`EVIDENCE=${directory}`);
const browser = await chromium.launch();
const results = [];
let page;
const fixture = { classroomId: null, sessionId: null, studentId: null, userIds: [] };
const accountsByRole = new Map();

function evidenceMask(targetPage) {
  return [
    targetPage.locator(".campus-header [data-sensitive-identity]"),
    targetPage.locator(".campus-header p.text-sm.font-medium"),
    targetPage.locator(".campus-header p.text-xs"),
    targetPage.locator('.campus-report a[href^="/reports/staff/people/"]'),
    targetPage.locator('.campus-report a[href^="/reports/attendance/students/"]'),
    targetPage.locator(".campus-report tbody td:first-child"),
  ];
}

try {
  const token = randomBytes(5).toString("hex");
  const [[year]] = await pool.query("SELECT id,starts_on FROM academic_years WHERE is_active=TRUE LIMIT 1");
  assert.ok(year, "TEST_ACTIVE_YEAR_REQUIRED");
  const [[term]] = await pool.query("SELECT id,starts_on FROM terms WHERE academic_year_id=? ORDER BY is_active DESC,term_no LIMIT 1", [year.id]);
  assert.ok(term, "TEST_TERM_REQUIRED");
  for (const [index, role] of ["admin", "executive", "teacher"].entries()) {
    const [created] = await pool.execute(
      "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย',?,?,?)",
      [`qa_reports_${role}_${token}`, `disabled-${randomBytes(24).toString("hex")}`, `QA${index}`, `Reports ${token}`, role],
    );
    const userId = Number(created.insertId);
    fixture.userIds.push(userId);
    await pool.execute(
      "INSERT INTO teachers(user_id,employee_code,prefix,firstname,lastname,position_name,employment_status) VALUES(?,?,'นาย',?,?,'ครู','ปฏิบัติงาน')",
      [userId, `QRP${index}${token}`, `QA${index}`, `Reports ${token}`],
    );
    accountsByRole.set(role, { id: userId, session_version: 0 });
  }
  const [room] = await pool.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',94,'ม.1/94')",
    [year.id],
  );
  fixture.classroomId = Number(room.insertId);
  await pool.execute(
    "INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary) VALUES(?,?,TRUE)",
    [fixture.classroomId, accountsByRole.get("teacher").id],
  );
  const [student] = await pool.execute(
    `INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code)
     VALUES(?,'เด็กชาย','QA','Reports','ม.1',94,?,'กำลังศึกษา','studying')`,
    [`QR${token}`.slice(0, 15), accountsByRole.get("teacher").id],
  );
  fixture.studentId = Number(student.insertId);
  await pool.execute(
    "INSERT INTO student_enrollments(student_id,academic_year_id,classroom_id,student_number,status,enrolled_at) VALUES(?,?,?,?, 'กำลังศึกษา',?)",
    [fixture.studentId, year.id, fixture.classroomId, 94, year.starts_on],
  );
  const date = new Date(`${term.starts_on.toISOString ? term.starts_on.toISOString().slice(0, 10) : term.starts_on}T00:00:00Z`).toISOString().slice(0, 10);
  const [session] = await pool.execute(
    "INSERT INTO student_attendance_sessions(attendance_date,academic_year_id,term_id,classroom_id,homeroom_teacher_id,status) VALUES(?,?,?,?,?,'submitted')",
    [date, year.id, term.id, fixture.classroomId, accountsByRole.get("teacher").id],
  );
  fixture.sessionId = Number(session.insertId);
  await pool.execute(
    "INSERT INTO student_attendance_records(session_id,student_id,status,note,recorded_by_teacher_id) VALUES(?,?,'มาเรียน',NULL,?)",
    [fixture.sessionId, fixture.studentId, accountsByRole.get("teacher").id],
  );
  await pool.execute(
    "INSERT INTO teacher_attendance(attendance_date,teacher_id,time_in,status,is_verified) VALUES(?,?,'07:30:00','มาปฏิบัติงาน',TRUE)",
    [date, accountsByRole.get("teacher").id],
  );
  const classroomId = fixture.classroomId;
  const staffDate = date;
  const students = [{ id: fixture.studentId }];
  const staffPeople = [{ id: accountsByRole.get("teacher").id }];

  for (const role of ["admin", "executive"].filter((value) => !process.env.CAMPUS_REPORT_QA_ROLE || value === process.env.CAMPUS_REPORT_QA_ROLE)) {
    const account = accountsByRole.get(role);
    assert.ok(account);
    const payload = Buffer.from(JSON.stringify({ accountType: "staff", issuedAt: Date.now(), sessionVersion: Number(account.session_version), userId: Number(account.id) })).toString("base64url");
    const signature = createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex");

    for (const width of [390, 1440, 768, 360].filter((value) => !process.env.CAMPUS_REPORT_QA_WIDTH || value === Number(process.env.CAMPUS_REPORT_QA_WIDTH))) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce", serviceWorkers: "block", isMobile: width < 1024, hasTouch: width < 1024 });
      await context.addCookies([{ name: "ncss_session", url: base, value: `${payload}.${signature}` }]);
      const writes = [];
      await context.route("**/*", (route) => {
        if (!["GET", "HEAD"].includes(route.request().method())) { writes.push(route.request().method()); return route.abort(); }
        return route.continue();
      });
      let errors = [];

      for (const report of ["staff", "attendance"].filter((value) => !process.env.CAMPUS_REPORT_QA_REPORT || value === process.env.CAMPUS_REPORT_QA_REPORT)) {
        for (const view of ["daily", "monthly"].filter((value) => !process.env.CAMPUS_REPORT_QA_VIEW || value === process.env.CAMPUS_REPORT_QA_VIEW)) {
          if (page && !page.isClosed()) await page.close();
          page = await context.newPage();
          errors = [];
          page.on("pageerror", (error) => errors.push(error.message));
          const selectedDate = report === "staff" ? staffDate : date;
          const query = new URLSearchParams({ view, date: selectedDate, month: selectedDate.slice(0, 7), ...(report === "attendance" ? { classroomId: String(classroomId) } : { filter: "all" }) });
          const response = await page.goto(`${base}/reports/${report}?${query}`, { waitUntil: "domcontentloaded", timeout: 60000 });
          assert.equal(response.status(), 200);
          await expect(page.locator(".campus-report")).toBeVisible();
          await page.waitForLoadState("load");
          await page.evaluate(() => document.fonts.ready);
          await page.addStyleTag({ content: 'dialog[aria-labelledby="daily-announcements-title"] { display: none !important; }' });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "No page overflow");
          const violations = (await new AxeBuilder({ page }).analyze()).violations;
          assert.deepEqual(violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })), []);
          const nested = await page.locator('.campus-report [role="region"]').evaluateAll((nodes) => nodes.filter((n) => n.getClientRects().length).some((n) => ["auto", "scroll"].includes(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1));
          assert.equal(nested, false, "Tables scroll vertically with document");
          const tables = page.locator(".campus-report table:visible");
          for (const table of await tables.all()) {
            const colors = await table.locator("tbody tr").evaluateAll((rows) => rows.slice(0, 3).map((row) => getComputedStyle(row).backgroundColor));
            if (colors.length >= 2) assert.notEqual(colors[0], colors[1], "Alternating row fills");
            assert.ok(colors.every((color) => color !== "rgba(0, 0, 0, 0)"), "Opaque rows protect sticky cells");
          }
          if (width >= 1024 && report === "staff" && view === "monthly") {
            assert.equal(await page.locator(".report-numeric-table tbody td:nth-child(2)").first().evaluate((n) => getComputedStyle(n).textAlign), "right");
            await expect(page.getByRole("columnheader", { name: "ผลรายเดือน (วัน)" })).toBeVisible();
          }
          if (width < 640 && view === "monthly") {
            const metricGrid = page.locator('.campus-report section[aria-label="ข้อมูลสรุป"]').first();
            if (await metricGrid.count()) assert.equal((await metricGrid.evaluate((node) => getComputedStyle(node).gridTemplateColumns)).split(" ").length, 2, "Monthly metrics use two mobile columns");
          }
          if (role === "executive") assert.equal(await page.getByRole("link", { name: "เปิดโหมดแก้ไข/ล้างข้อมูล" }).count(), 0);
          if (role === "admin" && [390, 1440].includes(width)) {
            await page.screenshot({
              path: join(directory, `${report}-${view}-${width}.png`),
              fullPage: true,
              mask: evidenceMask(page),
              maskColor: "#dce5ff",
            });
          }
          await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "No overflow with enlarged text");
          await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
          if (report === "staff" && view === "daily") {
            const next = page.getByRole("link", { name: "ถัดไป", exact: true });
            if (await next.count()) {
              const nextHref = await next.getAttribute("href");
              assert.ok(nextHref);
              await page.goto(new URL(nextHref, page.url()).toString(), { waitUntil: "domcontentloaded", timeout: 60000 });
              await expect(page).toHaveURL(/page=2/);
              assert.equal(new URL(page.url()).searchParams.get("date"), staffDate);
            }
            const unverifiedLink = page.getByRole("navigation", { name: "กรองสถานะบุคลากรประจำวัน" }).getByRole("link", { name: /^รอตรวจสอบ/ });
            const unverifiedHref = await unverifiedLink.getAttribute("href");
            assert.match(unverifiedHref ?? "", /filter=unverified/, "Filter link targets unverified records");
            await page.goto(new URL(unverifiedHref, page.url()).toString(), { waitUntil: "domcontentloaded", timeout: 60000 });
            await expect(page).toHaveURL(/filter=unverified/);
            assert.equal(new URL(page.url()).searchParams.has("page"), false);
          }
          assert.deepEqual(errors, []);
          assert.deepEqual(writes, []);
          results.push({ role, width, report, view, passed: true });
          console.log(`PASS ${role} ${width} ${report} ${view}`);
        }
      }
      if (role === "admin" && [390, 1440].includes(width)) {
        const secondaryRoutes = [
          `/reports/attendance/absent?date=${date}`,
          `/reports/attendance/students/${students[0].id}?classroomId=${classroomId}&month=${date.slice(0, 7)}`,
          `/reports/staff/people/${staffPeople[0].id}?month=${staffDate.slice(0, 7)}`,
          // SDQ report layout and role scope are covered by test:ux:sdq-workflow.
        ];
        for (const routePath of secondaryRoutes) {
          if (page && !page.isClosed()) await page.close();
          page = await context.newPage();
          const errors = [];
          page.on("pageerror", (error) => errors.push(error.message));
          const response = await page.goto(`${base}${routePath}`, { waitUntil: "domcontentloaded", timeout: 60000 });
          assert.equal(response.status(), 200, routePath);
          await expect(page.locator(".campus-report")).toBeVisible();
          await page.waitForLoadState("load");
          await page.evaluate(() => document.fonts.ready);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), routePath);
          assert.deepEqual(errors, [], routePath);
          results.push({ role: "admin", width, route: new URL(page.url()).pathname, passed: true });
          console.log(`PASS admin ${width} ${new URL(page.url()).pathname}`);
        }
      }
      await context.close();
    }
  }
} catch (error) {
  writeFileSync(join(directory, "failure.txt"), String(error.stack ?? error));
  if (page && !page.isClosed()) {
    await page.screenshot({ path: join(directory, "failure.png"), fullPage: true, mask: evidenceMask(page), maskColor: "#dce5ff" }).catch(() => {});
  }
  throw error;
} finally {
  writeFileSync(join(directory, "results.json"), JSON.stringify(results, null, 2));
  await browser.close();
  if (fixture.sessionId) {
    await pool.execute("DELETE FROM student_attendance_records WHERE session_id=?", [fixture.sessionId]);
    await pool.execute("DELETE FROM student_attendance_sessions WHERE id=?", [fixture.sessionId]);
  }
  if (fixture.userIds.length) await pool.query("DELETE FROM teacher_attendance WHERE teacher_id IN (?)", [fixture.userIds]);
  if (fixture.studentId) {
    await pool.execute("DELETE FROM student_enrollments WHERE student_id=?", [fixture.studentId]);
    await pool.execute("DELETE FROM students WHERE id=?", [fixture.studentId]);
  }
  if (fixture.classroomId) {
    await pool.execute("DELETE FROM classroom_advisors WHERE classroom_id=?", [fixture.classroomId]);
    await pool.execute("DELETE FROM classrooms WHERE id=?", [fixture.classroomId]);
  }
  if (fixture.userIds.length) {
    await pool.query("DELETE FROM teachers WHERE user_id IN (?)", [fixture.userIds]);
    await pool.query("DELETE FROM users WHERE id IN (?)", [fixture.userIds]);
  }
  await pool.end();
  console.log(JSON.stringify({ campusReportsFixtureCleanup: "complete", fixtureDatabase: "isolated_test" }));
}
