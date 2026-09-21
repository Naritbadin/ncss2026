// Local-only, read-only UI acceptance checks. No business form is submitted.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());
const base = process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3000";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "Use a local application server only");
const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, "127.0.0.1", "Use the local development tunnel only");
assert.equal(database.pathname, "/ncss2026_dev", "Read development database only");
assert.ok(process.env.AUTH_SECRET);
const pool = mysql.createPool({ uri: database.toString(), connectionLimit: 1 });
const directory = join(tmpdir(), "ncss-campus-m4", new Date().toISOString().replace(/[:.]/g, "-"));
mkdirSync(directory, { recursive: true });
console.log(`EVIDENCE=${directory}`);
const browser = await chromium.launch();
const motionPreference = process.env.CAMPUS_QA_MOTION === "no-preference" ? "no-preference" : "reduce";
const requestedRoles = new Set(
  (process.env.CAMPUS_QA_ROLES ?? "").split(",").map((value) => value.trim()).filter(Boolean),
);
const results = [];
let activePage;
try {
  for (const role of ["admin", "executive", "teacher", "student"].filter((value) => {
    if (process.env.CAMPUS_QA_ROLE) return value === process.env.CAMPUS_QA_ROLE;
    return requestedRoles.size === 0 || requestedRoles.has(value);
  })) {
    const [accounts] = await pool.query(role === "student"
      ? `SELECT sa.id,sa.session_version FROM student_accounts sa
         JOIN students s ON s.id=sa.student_id AND s.deleted_at IS NULL
         JOIN student_enrollments se ON se.student_id=s.id AND se.status='กำลังศึกษา'
         JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
         WHERE sa.locked_at IS NULL ORDER BY sa.id LIMIT 1`
      : `SELECT u.id,u.session_version FROM users u
         LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
         WHERE u.role=? AND u.deleted_at IS NULL
           AND (t.employment_status IS NULL OR t.employment_status='ปฏิบัติงาน')
         ORDER BY u.id LIMIT 1`, role === "student" ? [] : [role]);
    assert.ok(accounts[0], `Representative ${role} account required`);
    const account = accounts[0];
    const payload = Buffer.from(JSON.stringify({ accountType: role === "student" ? "student" : "staff", issuedAt: Date.now(), sessionVersion: Number(account.session_version), userId: Number(account.id) })).toString("base64url");
    const signature = createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex");
    for (const width of [390, 1440, 768, 360].filter((value) => !process.env.CAMPUS_QA_WIDTH || value === Number(process.env.CAMPUS_QA_WIDTH))) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: motionPreference, isMobile: width < 1024, hasTouch: width < 1024, serviceWorkers: "block" });
      await context.addCookies([{ name: "ncss_session", url: base, value: `${payload}.${signature}` }]);
      const attemptedWrites = [];
      await context.route("**/*", async (route) => {
        const request = route.request();
        if (request.method() !== "GET" && request.method() !== "HEAD") {
          attemptedWrites.push(request.method());
          return route.abort();
        }
        return route.continue();
      });
      const page = await context.newPage();
      activePage = page;
      const errors = [];
      page.on("pageerror", (error) => errors.push(`${new URL(page.url()).pathname}: ${error.stack ?? error.message}`));
      const routePath = `/${role}`;
      const response = await page.goto(`${base}${routePath}`, { waitUntil: "networkidle" });
      assert.equal(response.status(), 200);
      assert.equal(new URL(page.url()).pathname, routePath);
      await page.evaluate(() => {
        // Closing the native dialog is local UI state only; do not acknowledge
        // announcements in the database during a visual/navigation check.
        document.querySelector('dialog[aria-labelledby="daily-announcements-title"]')?.close();
        return document.fonts.ready;
      });
      const skipLink = page.getByRole("link", { name: "ข้ามไปยังเนื้อหาหลัก" });
      await page.keyboard.press("Tab");
      await expect(skipLink).toBeFocused();
      assert.equal(await skipLink.evaluate((node) => node.matches(":focus-visible")), true, "Skip link exposes keyboard focus");
      await page.keyboard.press("Enter");
      assert.equal(await page.locator("#main-content").evaluate((node) => document.activeElement === node), true, "Skip link moves focus to main content");
      const checkLayout = async () => {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${role} ${width}: horizontal overflow`);
        assert.equal(await page.locator(".campus-workspace").evaluate((node) => getComputedStyle(node).getPropertyValue("--primary").trim()), "#3454cf");
      };
      await checkLayout();
      const violations = (await new AxeBuilder({ page }).analyze()).violations;
      assert.deepEqual(violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })), [], `${role} ${width}: accessibility`);
      const nav = page.locator(".campus-navigation");
      assert.equal(await nav.locator('[aria-current="page"]').count(), 1);
      const menu = nav.getByRole("button", { name: role === "student" ? "เพิ่มเติม" : "เมนูทั้งหมด" });
      const navBox = await nav.boundingBox();
      if (width < 1024) assert.equal(Math.round(navBox.y + navBox.height), 900, "Mobile navigation stays at bottom");
      await menu.click();
      const dialog = page.locator("dialog.campus-menu[open]");
      await dialog.waitFor();
      const transitionDurationMs = await dialog.evaluate((node) => Math.max(...getComputedStyle(node).transitionDuration.split(",").map((value) => {
        const duration = Number.parseFloat(value);
        return value.trim().endsWith("ms") ? duration : duration * 1_000;
      })));
      if (motionPreference === "reduce") assert.ok(transitionDurationMs <= 1, "Reduce Motion removes dialog transition");
      else assert.ok(transitionDurationMs >= 150 && transitionDurationMs <= 250, "Dialog transition stays within the motion budget");
      await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("hidden");
      if (role === "teacher") assert.equal(await dialog.locator('a[href^="/admin"]').count(), 0);
      if (role === "admin") assert.equal(await dialog.locator('a[href="/admin/people"]').count(), 1);
      if (role === "executive") assert.equal(await dialog.locator('a[href="/teacher"]').count(), 0);
      if (role === "student") assert.equal(await dialog.locator('a[href="/student/calendar"]').count(), 1);
      await page.keyboard.press("Escape");
      assert.equal(await menu.evaluate((node) => document.activeElement === node), true, "Return focus after closing menu");
      await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("");
      await menu.click();
      const homeLink = dialog.locator(`a[href="${routePath}"]`);
      await homeLink.click();
      assert.equal(await page.locator("dialog.campus-menu[open]").count(), 0);
      await page.waitForLoadState("networkidle");

      if (["admin", "executive"].includes(role)) {
        const overview = page.locator("#daily-operations-overview");
        const roomPanel = overview.locator("section").filter({ has: page.getByRole("heading", { name: "การเช็กชื่อนักเรียนรายห้อง", exact: true }) });
        const initial = await roomPanel.locator(".daily-operations-scroll-region a").count();
        assert.ok(initial <= 6);
        const expand = roomPanel.getByRole("button", { name: /^แสดงทั้งหมด/ });
        if (await expand.count()) {
          await expand.click();
          assert.ok(await roomPanel.locator(".daily-operations-scroll-region a").count() > initial);
          assert.equal(await roomPanel.locator(".daily-operations-scroll-region").evaluate((node) => ["auto", "scroll"].includes(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight), false, "Expanded rooms scroll with the page");
          await roomPanel.getByRole("button", { name: "ย่อรายการ" }).click();
          assert.equal(await roomPanel.locator(".daily-operations-scroll-region a").count(), initial);
        }
        await roomPanel.getByRole("button", { name: /^เช็กแล้ว/ }).click();
        assert.equal(await roomPanel.getByRole("button", { name: /^เช็กแล้ว/ }).getAttribute("aria-pressed"), "true");
        await roomPanel.getByRole("button", { name: /^ทุกห้อง/ }).click();
        const staffPanel = overview.locator("section").filter({ has: page.getByRole("heading", { name: "การลงเวลาบุคลากร", exact: true }) });
        const staffInitial = await staffPanel.locator(".daily-operations-scroll-region a").count();
        const expandStaff = staffPanel.getByRole("button", { name: /^แสดงทั้งหมด/ });
        if (await expandStaff.count()) {
          await expandStaff.click();
          assert.ok(await staffPanel.locator(".daily-operations-scroll-region a").count() > staffInitial);
          assert.equal(await staffPanel.locator(".daily-operations-scroll-region").evaluate((node) => ["auto", "scroll"].includes(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight), false, "Expanded staff scroll with the page");
          await staffPanel.getByRole("button", { name: "ย่อรายการ" }).click();
        }
        await staffPanel.getByRole("button", { name: /^ลงข้อมูลแล้ว/ }).click();
        await expect(staffPanel.getByRole("button", { name: /^ลงข้อมูลแล้ว/ })).toHaveAttribute("aria-pressed", "true");
        await staffPanel.getByRole("button", { name: /^ทั้งหมด/ }).click();
        const nestedScroll = await overview.locator(".daily-operations-scroll-region").evaluateAll((regions) =>
          regions.some((node) => ["auto", "scroll"].includes(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight));
        assert.equal(nestedScroll, false, "Dashboard lists must scroll with the page");
        if (role === "admin") assert.equal(await page.locator('#staff-verification a[href*="filter=unverified"]').count(), 1);
        assert.ok(await overview.boundingBox().then((box) => box.y < 800), "Overview appears before secondary work");
      }
      if (role === "teacher") {
        assert.equal(await page.getByRole("button", { name: "บันทึกเวลาเข้าทำงานวันนี้", exact: true }).count(), 1);
        assert.ok(await page.getByRole("heading", { name: "1. ลงเวลามาทำงาน" }).boundingBox().then((box) => box.y < 650));
      }
      await page.evaluate(() => scrollTo(0, 0));
      if ([390, 1440].includes(width)) await page.screenshot({ path: join(directory, `${role}-${width}.png`), fullPage: true });
      if ([390, 1440].includes(width)) {
        const profilePath = role === "student" ? "/student/profile" : "/account/profile";
        await menu.click();
        await dialog.locator(`a[href="${profilePath}"]`).click();
        await page.waitForURL((url) => url.pathname === profilePath, { timeout: 60000 });
        await page.waitForLoadState("networkidle");
        await page.locator("main nav.campus-sticky-below-shell").first().waitFor();
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(() => document.querySelector('dialog[aria-labelledby="daily-announcements-title"]')?.close());
        const sectionNav = page.locator("main nav.campus-sticky-below-shell").first();
        await sectionNav.evaluate((node) => { scrollTo(0, node.getBoundingClientRect().top + scrollY + 250); });
        const headerBottom = async () => page.locator(".campus-header").evaluate((node) => node.getBoundingClientRect().bottom);
        await expect.poll(async () => (await sectionNav.boundingBox()).y + 1 >= await headerBottom(), { message: "Section navigation is not under the shell" }).toBe(true);
        await page.getByRole("button", { name: "แก้ไขข้อมูล", exact: true }).last().click();
        const editorHeader = page.locator("main header.campus-sticky-below-shell");
        await editorHeader.evaluate((node) => { scrollTo(0, node.getBoundingClientRect().top + scrollY + 200); });
        await expect.poll(async () => (await editorHeader.boundingBox()).y + 1 >= await headerBottom(), { message: "Editor close control stays below shell" }).toBe(true);
        const save = page.getByRole("button", { name: /บันทึก.*ของฉัน/ }).last();
        await save.scrollIntoViewIfNeeded();
        if (width < 1024) {
          const saveBox = await save.boundingBox();
          const bottomNav = await page.locator(".campus-navigation").boundingBox();
          assert.ok(saveBox.y + saveBox.height <= bottomNav.y + 1, "Save button is above bottom navigation");
        }
        await page.getByRole("button", { name: "ปิดโหมดแก้ไข", exact: true }).click();
        if (role === "admin") {
          const [days] = await pool.query("SELECT DATE_FORMAT(attendance_date,'%Y-%m-%d') date FROM teacher_attendance WHERE is_verified=FALSE ORDER BY attendance_date DESC LIMIT 1");
          if (days[0]) {
            const report = await page.goto(base + "/reports/staff?view=daily&filter=unverified&date=" + days[0].date, { waitUntil: "domcontentloaded", timeout: 60000 });
            await report.finished();
            assert.equal(report.status(), 200);
            await page.locator("#staff-list").waitFor();
            await page.evaluate(() => document.querySelector('dialog[aria-labelledby="daily-announcements-title"]')?.close());
            assert.ok(await page.getByRole("button", { name: /ตรวจสอบแล้ว|ยืนยัน/ }).count() > 0, "Historical report exposes verification action");
          } else console.log("NOTE: no unverified development record; report-action check not exercised");
        }
      }
      // Run DOM-mutating presentation checks only after all navigation and hydration.
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      await checkLayout();
      await page.evaluate(() => {
        document.documentElement.style.removeProperty("font-size");
        if (!document.documentElement.getAttribute("style")) document.documentElement.removeAttribute("style");
      });
      await page.emulateMedia({ forcedColors: "active" });
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
      let reachedMenuWithKeyboard = false;
      for (let tabIndex = 0; tabIndex < 80; tabIndex += 1) {
        await page.keyboard.press("Tab");
        if (await menu.evaluate((node) => document.activeElement === node)) {
          reachedMenuWithKeyboard = true;
          break;
        }
      }
      assert.equal(reachedMenuWithKeyboard, true, "Menu is reachable with the keyboard");
      const forcedColorFocus = await menu.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          isVisible: node.matches(":focus-visible"),
          outlineStyle: style.outlineStyle,
          outlineWidth: Number.parseFloat(style.outlineWidth),
        };
      });
      assert.equal(forcedColorFocus.isVisible, true, "Menu keeps keyboard focus in forced colors mode");
      assert.notEqual(forcedColorFocus.outlineStyle, "none", "Forced colors exposes an outline");
      assert.ok(forcedColorFocus.outlineWidth >= 2, "Forced colors focus outline is at least 2px");

      assert.deepEqual(attemptedWrites, [], "No data-changing requests during UI QA");
      assert.deepEqual(errors, []);
      results.push({ role, width, passed: true });
      console.log(`PASS ${role} ${width}`);
      await context.close();
    }
  }
} catch (error) {
  writeFileSync(join(directory, "failure.txt"), String(error.stack ?? error));
  await activePage?.screenshot({ path: join(directory, "failure.png"), fullPage: true }).catch(() => {});
  console.error(error);
  process.exitCode = 1;
} finally {
  writeFileSync(join(directory, "results.json"), JSON.stringify(results, null, 2));
  await browser.close();
  await pool.end();
}
