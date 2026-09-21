// Local-only, read-only screenshots for UI before/after comparisons.
import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const baseUrl = process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3000";
const parsedBaseUrl = new URL(baseUrl);
if (!["127.0.0.1", "localhost"].includes(parsedBaseUrl.hostname)) {
  throw new Error("UI evidence capture can run against localhost only");
}
if (!process.env.AUTH_SECRET) throw new Error("AUTH_SECRET is required");

const databaseUrl = new URL(process.env.DATABASE_URL);
if (!["127.0.0.1", "localhost"].includes(databaseUrl.hostname) || databaseUrl.pathname !== "/ncss2026_dev") {
  throw new Error("UI evidence capture requires the local ncss2026_dev tunnel");
}
const sslMode = databaseUrl.searchParams.get("ssl-mode");
databaseUrl.searchParams.delete("ssl-mode");
const inlineCert = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n").trim();
const certPath = process.env.DATABASE_CA_CERT_PATH?.trim();
const ca = certPath ? readFileSync(certPath, "utf8").trim() : inlineCert;
const pool = mysql.createPool({
  connectionLimit: 1,
  ssl: sslMode?.toUpperCase() === "REQUIRED"
    ? { ca, minVersion: "TLSv1.2", rejectUnauthorized: true }
    : undefined,
  uri: databaseUrl.toString(),
});

async function first(sql, values = []) {
  const [rows] = await pool.execute(sql, values);
  return rows[0] ?? null;
}

function sessionCookie(account) {
  const payload = Buffer.from(JSON.stringify({
    accountType: account.accountType,
    issuedAt: Date.now(),
    sessionVersion: Number(account.session_version),
    userId: Number(account.id),
  }), "utf8").toString("base64url");
  const signature = createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex");
  return `${payload}.${signature}`;
}

const activeStaffWhere = `
  u.deleted_at IS NULL
  AND (t.employment_status IS NULL OR t.employment_status = 'ปฏิบัติงาน')`;
const staffAccount = (role) => first(
  `SELECT u.id,u.session_version,'staff' accountType
   FROM users u LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
   WHERE u.role=? AND ${activeStaffWhere} ORDER BY u.id LIMIT 1`,
  [role],
);
const routeCases = [
  { account: await staffAccount("admin"), role: "admin", route: "/admin" },
  { account: await staffAccount("executive"), role: "executive", route: "/executive" },
  { account: await staffAccount("teacher"), role: "teacher", route: "/teacher" },
  {
    account: await first(
      `SELECT sa.id,sa.session_version,'student' accountType
       FROM student_accounts sa
       INNER JOIN students s ON s.id=sa.student_id AND s.deleted_at IS NULL
       INNER JOIN student_enrollments se ON se.student_id=s.id AND se.status='กำลังศึกษา'
       INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
       WHERE sa.locked_at IS NULL ORDER BY sa.id LIMIT 1`,
    ),
    role: "student",
    route: "/student",
  },
];
if (routeCases.some(({ account }) => !account)) {
  throw new Error("UI evidence capture requires representative accounts for every role");
}

const requestedRoles = new Set(
  (process.env.UI_CAPTURE_ROLES ?? "").split(",").map((value) => value.trim()).filter(Boolean),
);
const selectedCases = requestedRoles.size
  ? routeCases.filter(({ role }) => requestedRoles.has(role))
  : routeCases;
const viewports = [
  { height: 844, name: "mobile", width: 390 },
  { height: 1000, name: "desktop", width: 1440 },
];
const requestedViewports = new Set(
  (process.env.UI_CAPTURE_VIEWPORTS ?? "").split(",").map((value) => value.trim()).filter(Boolean),
);
const selectedViewports = requestedViewports.size
  ? viewports.filter(({ name }) => requestedViewports.has(name))
  : viewports;
const outputDirectory = process.env.UI_CAPTURE_DIR?.trim()
  || join(tmpdir(), "ncss2026-ui-comparison", new Date().toISOString().replace(/[:.]/g, "-"));
mkdirSync(outputDirectory, { recursive: true });

const browser = await chromium.launch({ headless: true });
const results = [];
try {
  for (const routeCase of selectedCases) {
    for (const viewport of selectedViewports) {
      const context = await browser.newContext({ reducedMotion: "reduce", viewport });
      await context.addCookies([{
        httpOnly: true,
        name: "ncss_session",
        sameSite: "Lax",
        url: baseUrl,
        value: sessionCookie(routeCase.account),
      }]);
      const page = await context.newPage();
      const pageErrors = [];
      page.on("pageerror", (error) => pageErrors.push(error.stack ?? error.message));
      const response = await page.goto(`${baseUrl}${routeCase.route}`, { waitUntil: "networkidle" });
      if (!response?.ok()) throw new Error(`${routeCase.route} returned ${response?.status() ?? "no response"}`);
      await page.evaluate(() => {
        for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
      });
      await page.waitForTimeout(150);
      if (pageErrors.length) throw new Error(`${routeCase.route} browser error: ${pageErrors.join(" | ")}`);
      const layout = await page.evaluate(() => ({
        documentHeightPx: document.documentElement.scrollHeight,
        horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        viewportCount: Math.round((document.documentElement.scrollHeight / window.innerHeight) * 10) / 10,
      }));
      const screenshot = join(outputDirectory, `${routeCase.role}-${viewport.name}.png`);
      await page.screenshot({ fullPage: true, path: screenshot });
      results.push({ ...layout, role: routeCase.role, route: routeCase.route, screenshot, viewport: viewport.name });
      await context.close();
    }
  }
} finally {
  await browser.close();
  await pool.end();
}

const reportPath = join(outputDirectory, "results.json");
writeFileSync(reportPath, `${JSON.stringify({ baseUrl, results }, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ outputDirectory, reportPath, results }, null, 2));
