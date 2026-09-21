import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const baseUrl = process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3000";
const parsedBaseUrl = new URL(baseUrl);
if (!["127.0.0.1", "localhost"].includes(parsedBaseUrl.hostname)) {
  throw new Error("UI performance measurement can run against localhost only");
}
if (!process.env.AUTH_SECRET) throw new Error("AUTH_SECRET is required");

const databaseUrl = new URL(process.env.DATABASE_URL);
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

async function first(sql) {
  const [rows] = await pool.execute(sql);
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
const admin = await first(
  `SELECT u.id,u.session_version,'staff' accountType
   FROM users u LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
   WHERE u.role='admin' AND ${activeStaffWhere} ORDER BY u.id LIMIT 1`,
);
const teacher = await first(
  `SELECT u.id,u.session_version,'staff' accountType
   FROM users u LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
   WHERE u.role='teacher' AND ${activeStaffWhere} ORDER BY u.id LIMIT 1`,
);
const student = await first(
  `SELECT sa.id,sa.session_version,'student' accountType
   FROM student_accounts sa
   INNER JOIN students s ON s.id=sa.student_id AND s.deleted_at IS NULL
   INNER JOIN student_enrollments se ON se.student_id=s.id AND se.status='กำลังศึกษา'
   INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
   WHERE sa.locked_at IS NULL ORDER BY sa.id LIMIT 1`,
);
if (!admin || !teacher || !student) {
  throw new Error("Performance measurement requires representative admin, teacher, and student accounts");
}

const routeCases = [
  { account: admin, route: "/admin" },
  { account: admin, expectedCharts: 2, route: "/executive" },
  { account: admin, expectedCharts: 1, route: "/reports/attendance" },
  { account: admin, expectedCharts: 2, route: "/information" },
  { account: admin, expectedCharts: 2, route: "/reports/sdq" },
  { account: admin, route: "/calendar" },
  { account: admin, route: "/account/profile" },
  { account: teacher, route: "/teacher" },
  { account: student, route: "/student" },
];
const requestedRoutes = new Set(
  (process.env.PERF_ROUTES ?? "").split(",").map((value) => value.trim()).filter(Boolean),
);
const selectedCases = requestedRoutes.size
  ? routeCases.filter(({ route }) => requestedRoutes.has(route))
  : routeCases;
const runs = Math.max(1, Math.min(5, Number(process.env.PERF_RUNS) || 3));
const enforceBudget = process.env.PERF_ENFORCE_BUDGET === "1" || process.argv.includes("--enforce-budget");
const measureDeferredCharts = process.env.PERF_SKIP_DEFERRED_CHARTS !== "1";
const budgets = {
  chartRevealMs: 1_000,
  cls: 0.1,
  fcpMs: 1_000,
  lcpMs: 1_500,
  ttfbMs: 750,
};
const browser = await chromium.launch({ headless: true });
const samples = [];

for (const routeCase of selectedCases) {
  for (let run = 1; run <= runs; run += 1) {
    const context = await browser.newContext({ viewport: { height: 844, width: 390 } });
    await context.addCookies([{
      domain: parsedBaseUrl.hostname,
      httpOnly: true,
      name: "ncss_session",
      path: "/",
      sameSite: "Lax",
      secure: false,
      value: sessionCookie(routeCase.account),
    }]);
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.stack ?? error.message));
    await page.addInitScript(() => {
      window.__ncssPerf = { cls: 0, lcp: 0 };
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        window.__ncssPerf.lcp = entries.at(-1)?.startTime ?? window.__ncssPerf.lcp;
      }).observe({ buffered: true, type: "largest-contentful-paint" });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.__ncssPerf.cls += entry.value;
        }
      }).observe({ buffered: true, type: "layout-shift" });
    });
    const response = await page.goto(`${baseUrl}${routeCase.route}`, { waitUntil: "networkidle" });
    if (!response?.ok()) throw new Error(`${routeCase.route} returned ${response?.status() ?? "no response"}`);
    await page.waitForTimeout(250);
    if (pageErrors.length) throw new Error(`${routeCase.route} browser error: ${pageErrors.join(" | ")}`);
    const metrics = await page.evaluate(() => {
      const navigation = performance.getEntriesByType("navigation")[0];
      const resources = performance.getEntriesByType("resource");
      const scripts = resources.filter((entry) => entry.name.includes("/_next/static/chunks/") && entry.name.endsWith(".js"));
      const paints = Object.fromEntries(performance.getEntriesByType("paint").map((entry) => [entry.name, entry.startTime]));
      const bytes = (entry) => entry.transferSize || entry.encodedBodySize || entry.decodedBodySize || 0;
      return {
        cls: window.__ncssPerf?.cls ?? 0,
        documentHeightPx: document.documentElement.scrollHeight,
        domProcessingMs: Math.max(0, navigation.domContentLoadedEventEnd - navigation.responseEnd),
        domReadyMs: navigation.domContentLoadedEventEnd,
        fcpMs: paints["first-contentful-paint"] ?? null,
        firstRenderAfterResponseMs: paints["first-contentful-paint"]
          ? Math.max(0, paints["first-contentful-paint"] - navigation.responseEnd)
          : null,
        jsDecodedBytes: scripts.reduce((total, entry) => total + entry.decodedBodySize, 0),
        jsRequests: scripts.length,
        jsTransferBytes: scripts.reduce((total, entry) => total + bytes(entry), 0),
        lcpMs: window.__ncssPerf?.lcp || null,
        loadMs: navigation.loadEventEnd,
        responseDownloadMs: Math.max(0, navigation.responseEnd - navigation.responseStart),
        ttfbMs: navigation.responseStart,
        viewportCount: Math.round((document.documentElement.scrollHeight / window.innerHeight) * 10) / 10,
      };
    });
    if (routeCase.expectedCharts && measureDeferredCharts) {
      metrics.dialogsClosedForScroll = await page.locator("dialog[open]").count();
      await page.evaluate(() => {
        for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
        for (const details of document.querySelectorAll("details:has([data-deferred-render])")) details.open = true;
      });
      await page.waitForTimeout(100);
      await page.evaluate(() => { window.__ncssPerf.cls = 0; });
      const deferred = page.locator("[data-deferred-render]");
      const deferredCount = await deferred.count();
      if (deferredCount !== routeCase.expectedCharts) {
        throw new Error(`${routeCase.route} expected ${routeCase.expectedCharts} deferred charts, found ${deferredCount}`);
      }
      metrics.chartHeightsBefore = await deferred.evaluateAll((elements) =>
        elements.map((element) => Math.round(element.getBoundingClientRect().height)),
      );
      metrics.chartRevealMs = [];
      for (let index = 0; index < deferredCount; index += 1) {
        const revealStartedAt = Date.now();
        await deferred.nth(index).scrollIntoViewIfNeeded();
        await page.waitForFunction(
          (position) => document.querySelectorAll("[data-deferred-render]")[position]?.getAttribute("data-ready") === "true",
          index,
        );
        await deferred.nth(index).locator(".recharts-wrapper").waitFor({ state: "visible" });
        metrics.chartRevealMs.push(Date.now() - revealStartedAt);
      }
      await page.waitForFunction(
        (expected) => document.querySelectorAll(".recharts-wrapper").length >= expected,
        routeCase.expectedCharts,
      );
      await page.waitForTimeout(100);
      metrics.chartsAfterScroll = await page.locator(".recharts-wrapper").count();
      metrics.clsAfterCharts = await page.evaluate(() => window.__ncssPerf?.cls ?? 0);
      metrics.chartHeightsAfter = await deferred.evaluateAll((elements) =>
        elements.map((element) => Math.round(element.getBoundingClientRect().height)),
      );
    }
    samples.push({ route: routeCase.route, run, ...metrics });
    await context.close();
  }
}

await browser.close();
await pool.end();

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};
const kb = (bytes) => Math.round((bytes / 1024) * 10) / 10;
const report = selectedCases.map(({ route }) => {
  const routeSamples = samples.filter((sample) => sample.route === route);
  return {
    route,
    cls: median(routeSamples.map((sample) => sample.cls)),
    documentHeightPx: Math.round(median(routeSamples.map((sample) => sample.documentHeightPx))),
    domProcessingMs: Math.round(median(routeSamples.map((sample) => sample.domProcessingMs))),
    domReadyMs: Math.round(median(routeSamples.map((sample) => sample.domReadyMs))),
    fcpMs: Math.round(median(routeSamples.map((sample) => sample.fcpMs ?? 0))),
    firstRenderAfterResponseMs: Math.round(median(routeSamples.map((sample) => sample.firstRenderAfterResponseMs ?? 0))),
    jsDecodedKb: kb(median(routeSamples.map((sample) => sample.jsDecodedBytes))),
    jsRequests: median(routeSamples.map((sample) => sample.jsRequests)),
    jsTransferKb: kb(median(routeSamples.map((sample) => sample.jsTransferBytes))),
    lcpMs: Math.round(median(routeSamples.map((sample) => sample.lcpMs ?? 0))),
    loadMs: Math.round(median(routeSamples.map((sample) => sample.loadMs))),
    responseDownloadMs: Math.round(median(routeSamples.map((sample) => sample.responseDownloadMs))),
    ttfbMs: Math.round(median(routeSamples.map((sample) => sample.ttfbMs))),
    viewportCount: median(routeSamples.map((sample) => sample.viewportCount)),
    ...(routeSamples[0].chartsAfterScroll === undefined
      ? {}
      : {
          chartsAfterScroll: median(routeSamples.map((sample) => sample.chartsAfterScroll)),
          chartHeightsAfter: routeSamples[0].chartHeightsAfter,
          chartHeightsBefore: routeSamples[0].chartHeightsBefore,
          chartRevealMs: routeSamples[0].chartRevealMs.map((_, index) =>
            Math.round(median(routeSamples.map((sample) => sample.chartRevealMs[index]))),
          ),
          maxChartRevealMs: Math.round(median(routeSamples.map((sample) => Math.max(...sample.chartRevealMs)))),
          clsAfterCharts: median(routeSamples.map((sample) => sample.clsAfterCharts)),
        }),
  };
});

const budgetViolations = report.flatMap((route) => [
  route.ttfbMs > budgets.ttfbMs ? `${route.route}: TTFB ${route.ttfbMs}ms > ${budgets.ttfbMs}ms` : null,
  route.fcpMs > budgets.fcpMs ? `${route.route}: FCP ${route.fcpMs}ms > ${budgets.fcpMs}ms` : null,
  route.lcpMs > budgets.lcpMs ? `${route.route}: LCP ${route.lcpMs}ms > ${budgets.lcpMs}ms` : null,
  route.cls > budgets.cls ? `${route.route}: CLS ${route.cls} > ${budgets.cls}` : null,
  route.maxChartRevealMs !== undefined && route.maxChartRevealMs > budgets.chartRevealMs
    ? `${route.route}: chart reveal ${route.maxChartRevealMs}ms > ${budgets.chartRevealMs}ms`
    : null,
].filter(Boolean));

console.log(JSON.stringify({
  baseUrl,
  budgetStatus: budgetViolations.length ? "failed" : "passed",
  budgetViolations,
  budgets,
  note: "Local production build; fresh mobile browser context per run; no CPU or network throttling",
  deferredChartMeasurement: measureDeferredCharts ? "enabled" : "skipped for legacy comparison",
  report,
  runs,
}, null, 2));

if (enforceBudget && budgetViolations.length) process.exitCode = 1;
