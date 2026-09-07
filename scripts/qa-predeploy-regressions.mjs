import assert from "node:assert/strict";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";
import { createHmac } from "node:crypto";
import { chromium } from "@playwright/test";

nextEnv.loadEnvConfig(process.cwd());
const url = new URL(process.env.DATABASE_URL);
if (!["localhost", "127.0.0.1"].includes(url.hostname) || !url.pathname.endsWith("_dev")) throw Error("LOCAL_DEV_ONLY");
url.searchParams.delete("ssl-mode");
const db = await mysql.createConnection({ uri: url.toString(), connectTimeout: 5000 });
let browser;
try {
  const [users] = await db.query("SELECT id,session_version FROM users WHERE role='admin' AND deleted_at IS NULL LIMIT 1");
  assert.ok(users[0], "Local admin fixture required");
  const actor = users[0];
  const payload = Buffer.from(JSON.stringify({ accountType: "staff", issuedAt: Date.now(), sessionVersion: Number(actor.session_version), userId: Number(actor.id) })).toString("base64url");
  const signature = createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex");
  browser = await chromium.launch();
  const context = await browser.newContext();
  await context.addCookies([{ name: "ncss_session", url: "http://127.0.0.1:3000", value: `${payload}.${signature}` }]);
  const page = await context.newPage();
  for (const route of ["/work/new", "/incoming-documents/new"]) {
    await page.goto(`http://127.0.0.1:3000${route}`);
    const search = page.getByRole("searchbox", { name: "ค้นหาผู้รับผิดชอบ" });
    await search.waitFor();
    const picker = search.locator("../..");
    const boxes = picker.locator('input[type="checkbox"]');
    assert.ok(await boxes.count() >= 2, "Two assignee fixtures required");
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    const ids = [await boxes.nth(0).inputValue(), await boxes.nth(1).inputValue()];
    await search.fill("NO_MATCH_REGRESSION");
    const form = page.locator("form").filter({ has: search });
    assert.deepEqual(await form.evaluate(el => new FormData(el).getAll("assigneeIds")), ids);
    await search.fill("");
    for (const id of ids) assert.ok(await boxes.filter({ visible: true }).locator(`xpath=self::input[@value='${id}']`).isChecked());
    await boxes.nth(0).uncheck();
    assert.deepEqual(await form.evaluate(el => new FormData(el).getAll("assigneeIds")), [ids[1]]);
    console.log(JSON.stringify({ route, assigneeSelection: "passed" }));
  }
  await page.goto("http://127.0.0.1:3000/calendar?month=2026-09&announcementQ=NO_MATCH_REGRESSION&announcementPage=999");
  const clear = await page.getByRole("link", { name: "ล้างค้นหา" }).getAttribute("href");
  const target = new URL(clear, page.url());
  assert.equal(target.searchParams.has("announcementQ"), false);
  assert.equal(target.searchParams.has("announcementPage"), false);
  assert.equal(target.searchParams.get("month"), "2026-09");
  assert.ok(await page.getByRole("link", { name: "กลับหน้าก่อนหน้า" }).isVisible());
  console.log(JSON.stringify({ announcementNavigation: "passed", mutations: "none" }));
} finally {
  await browser?.close();
  await db.end();
}
