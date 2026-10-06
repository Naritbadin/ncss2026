import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

import { chromium } from "@playwright/test";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());

const baseUrl = process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3000";
const parsedBaseUrl = new URL(baseUrl);
assert.ok(["127.0.0.1", "localhost"].includes(parsedBaseUrl.hostname), "QA_LOCALHOST_ONLY");
assert.ok(process.env.AUTH_SECRET, "AUTH_SECRET_REQUIRED");

const databaseUrl = new URL(process.env.DATABASE_URL);
assert.ok(
  ["127.0.0.1", "localhost"].includes(databaseUrl.hostname)
    && databaseUrl.pathname === "/ncss2026_dev",
  "QA_DEV_TUNNEL_ONLY",
);
databaseUrl.searchParams.delete("ssl-mode");

const db = await mysql.createConnection(databaseUrl.toString());
const [[admin]] = await db.query(
  "SELECT id,session_version FROM users WHERE role='admin' AND deleted_at IS NULL ORDER BY id LIMIT 1",
);
await db.end();
assert.ok(admin, "QA_ADMIN_REQUIRED");

const payload = Buffer.from(JSON.stringify({
  accountType: "staff",
  issuedAt: Date.now(),
  sessionVersion: Number(admin.session_version),
  userId: Number(admin.id),
}), "utf8").toString("base64url");
const signature = createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex");

const browser = await chromium.launch();
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport });
    await context.addCookies([{
      name: "ncss_session",
      url: baseUrl,
      value: `${payload}.${signature}`,
    }]);
    const page = await context.newPage();
    for (const step of ["1", "2", "3", "4"]) {
      await page.goto(`${baseUrl}/admin/academic-year?step=${step}`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "จัดการปีการศึกษา" }).waitFor();
      assert.equal(await page.locator("main").count(), 1);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      assert.ok(overflow <= 2, `ACADEMIC_YEAR_PAGE_OVERFLOW_${viewport.width}_STEP_${step}: ${overflow}`);
    }
    await context.close();
  }
  console.log(JSON.stringify({ academicYearSteps: 4, desktop: "passed", mobile: "passed", writes: 0 }));
} finally {
  await browser.close();
}
