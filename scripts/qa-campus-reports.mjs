// M5 foundation: local read-only checks; never submit business actions.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());
const base = "http://127.0.0.1:3000";
const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.pathname, "/ncss2026_dev");
assert.ok(process.env.AUTH_SECRET);
const pool = mysql.createPool({ uri: database.toString(), connectionLimit: 1 });
const directory = join(tmpdir(), "ncss-campus-m5", new Date().toISOString().replace(/[:.]/g, "-"));
mkdirSync(directory, { recursive: true });
console.log(`EVIDENCE=${directory}`);
const browser = await chromium.launch();
const results = [];
let page;

function evidenceMask(targetPage) {
  return [
    targetPage.locator(".campus-header p.text-sm.font-medium"),
    targetPage.locator(".campus-header p.text-xs"),
    targetPage.locator('.campus-report a[href^="/reports/staff/people/"]'),
    targetPage.locator('.campus-report a[href^="/reports/attendance/students/"]'),
    targetPage.locator(".campus-report tbody td:first-child"),
  ];
}

try {
  const [sessions] = await pool.query("SELECT classroom_id,DATE_FORMAT(attendance_date,'%Y-%m-%d') date FROM student_attendance_sessions ORDER BY attendance_date DESC LIMIT 1");
  assert.ok(sessions[0], "Need a development attendance session");
  const { classroom_id: classroomId, date } = sessions[0];
  const [staffDates] = await pool.query("SELECT DATE_FORMAT(MAX(attendance_date),'%Y-%m-%d') date FROM teacher_attendance");
  const staffDate = staffDates[0].date ?? date;
  const [students] = await pool.query("SELECT student_id id FROM student_enrollments WHERE classroom_id=? ORDER BY student_number,id LIMIT 1", [classroomId]);
  const [staffPeople] = await pool.query("SELECT u.id FROM users u WHERE u.role IN ('teacher','admin','trainee') AND u.deleted_at IS NULL ORDER BY u.id LIMIT 1");
  assert.ok(students[0] && staffPeople[0], "Need representative development people");

  for (const role of ["admin", "executive"].filter((value) => !process.env.CAMPUS_REPORT_QA_ROLE || value === process.env.CAMPUS_REPORT_QA_ROLE)) {
    const [accounts] = await pool.query("SELECT id,session_version FROM users WHERE role=? AND deleted_at IS NULL ORDER BY id LIMIT 1", [role]);
    assert.ok(accounts[0]);
    const payload = Buffer.from(JSON.stringify({ accountType: "staff", issuedAt: Date.now(), sessionVersion: Number(accounts[0].session_version), userId: Number(accounts[0].id) })).toString("base64url");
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
          "/reports/sdq",
          `/reports/sdq/classrooms/${classroomId}`,
          `/reports/sdq/students/${students[0].id}`,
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
  await pool.end();
}
