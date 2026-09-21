import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const baseUrl = process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3000";
assert.ok(
  ["127.0.0.1", "localhost"].includes(new URL(baseUrl).hostname),
  "PWA QA is restricted to a local application server",
);

const browser = await chromium.launch();
const context = await browser.newContext({
  hasTouch: true,
  isMobile: true,
  reducedMotion: "reduce",
  serviceWorkers: "allow",
  viewport: { width: 390, height: 844 },
});

try {
  const desktopContext = await browser.newContext({
    reducedMotion: "reduce",
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
  });
  const desktopPage = await desktopContext.newPage();
  await desktopPage.goto(baseUrl + "/login", { waitUntil: "networkidle" });
  await desktopPage.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  assert.equal(
    await desktopPage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1),
    true,
    "Login must reflow without horizontal page overflow at 200% text size",
  );
  const loginTitle = desktopPage.getByRole("heading", { name: "ระบบสารสนเทศเพื่อการบริหารจัดการโรงเรียน" });
  assert.equal(await loginTitle.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), true, "Login title must not be clipped at 200% text size");
  const loginAccessibility = await new AxeBuilder({ page: desktopPage }).analyze();
  assert.deepEqual(loginAccessibility.violations.map((violation) => violation.id), [], "Zoomed login must remain accessible");
  await desktopContext.close();

  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto(baseUrl + "/login", { waitUntil: "networkidle" });
  await page.evaluate(async () => {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((registration) => registration.unregister()));
    const cacheKeys = await caches.keys();
    await Promise.all(cacheKeys.map((key) => caches.delete(key)));
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  assert.equal(
    await page.getByText("มีเวอร์ชันใหม่พร้อมใช้งาน", { exact: true }).count(),
    0,
    "First installation must not be presented as an update",
  );

  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  const offlineNotice = page.locator('.pwa-lifecycle-notice[data-state="offline"]');
  await offlineNotice.waitFor();
  assert.equal(
    await offlineNotice.getByText("ขณะนี้ไม่ได้เชื่อมต่ออินเทอร์เน็ต", { exact: true }).count(),
    1,
  );
  const noticeBox = await offlineNotice.boundingBox();
  assert.ok(noticeBox && noticeBox.x >= 0 && noticeBox.x + noticeBox.width <= 390);
  const accessibility = await new AxeBuilder({ page }).analyze();
  assert.deepEqual(
    accessibility.violations.map((violation) => violation.id),
    [],
    "Offline notice must remain accessible",
  );

  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  const restoredNotice = page.locator('.pwa-lifecycle-notice[data-state="restored"]');
  await restoredNotice.waitFor();
  assert.equal(await restoredNotice.getByRole("button", { name: "โหลดล่าสุด" }).count(), 1);

  const serviceWorkerSource = await page.evaluate(() =>
    fetch("/sw.js", { cache: "no-store" }).then((response) => response.text()),
  );
  assert.match(
    serviceWorkerSource,
    /self\.skipWaiting\(\)/,
    "A new worker must activate in the background without asking the user",
  );
  assert.match(
    serviceWorkerSource,
    /new Request\(url, \{ cache: "reload" \}\)/,
    "A new worker must refresh its offline assets instead of copying stale HTTP cache",
  );
  await context.setOffline(true);
  await page.goto(baseUrl + "/pwa-offline-check", { waitUntil: "domcontentloaded" });
  assert.equal(
    await page.getByRole("heading", { name: "ไม่ได้เชื่อมต่ออินเทอร์เน็ต" }).count(),
    1,
  );
  assert.equal(await page.getByRole("link", { name: "ลองใหม่" }).count(), 1);
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1),
    true,
    "Offline fallback must reflow without horizontal page overflow at 200% text size",
  );
  assert.deepEqual(pageErrors, []);
  console.log("PASS login reflow, PWA registration, network feedback, and offline fallback");
} finally {
  await context.setOffline(false).catch(() => undefined);
  await context.close();
  await browser.close();
}
