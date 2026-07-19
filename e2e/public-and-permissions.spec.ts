import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("login remains usable on desktop and mobile widths", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("#username")).toBeVisible();
  await expect(page.locator("#password")).toBeVisible();
  await expect(page.locator('button[type="submit"]')).toBeVisible();

  await page.setViewportSize({ height: 844, width: 390 });
  await expect(page.locator("#username")).toBeVisible();
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const seriousOrCritical = accessibility.violations.filter(
    (violation) => violation.impact === "serious" || violation.impact === "critical",
  );
  expect(seriousOrCritical).toEqual([]);
});

test("unauthenticated dashboard requests redirect to login", async ({ request }) => {
  for (const path of ["/teacher", "/admin", "/student-care", "/reports/sdq"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect([303, 307, 308]).toContain(response.status());
    expect(response.headers().location).toContain("/login");
  }
});

test("public PWA assets and security headers are available", async ({ request }) => {
  const login = await request.get("/login");
  expect(login.ok()).toBe(true);
  expect(login.headers()["x-content-type-options"]).toBe("nosniff");
  expect(login.headers()["content-security-policy"]).toBeTruthy();

  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  const manifestBody = await manifest.json();
  expect(manifestBody.start_url).toBe("/login");

  const serviceWorker = await request.get("/sw.js");
  expect(serviceWorker.ok()).toBe(true);
});

test("health endpoint reflects database reachability without exposing errors", async ({ request }) => {
  const response = await request.get("/api/health");
  if (process.env.PLAYWRIGHT_EXPECT_HEALTHY_DB === "1") {
    expect(response.status()).toBe(200);
  } else {
    expect([200, 503]).toContain(response.status());
  }
  const body = await response.json();
  expect(typeof body.ok).toBe("boolean");
  expect(body).not.toHaveProperty("error");
  expect(body).not.toHaveProperty("message");
});
