import assert from "node:assert/strict";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";
import { createHmac, randomBytes } from "node:crypto";
import { chromium } from "@playwright/test";

nextEnv.loadEnvConfig(process.cwd());
const baseUrl = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3102";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(baseUrl).hostname), "LOCALHOST_ONLY");
const url = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(
  ["localhost", "127.0.0.1"].includes(url.hostname)
    && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(url.pathname),
  "TEST_DATABASE_REQUIRED",
);
url.searchParams.delete("ssl-mode");
const db = await mysql.createConnection({ uri: url.toString(), connectTimeout: 5000 });
const token = randomBytes(5).toString("hex");
const fixture = { userIds: [], workGroupId: null, documentId: null, workItemId: null };
let browser;
try {
  for (const [index, role] of ["admin", "teacher", "teacher"].entries()) {
    const lastname = role === "admin" ? `Admin ${token}` : `Picker ${token}`;
    const [created] = await db.execute(
      "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย',?,?,?)",
      [`qa_predeploy_${index}_${token}`, `disabled-${randomBytes(24).toString("hex")}`, `QA${index}`, lastname, role],
    );
    const userId = Number(created.insertId);
    fixture.userIds.push(userId);
    await db.execute(
      "INSERT INTO teachers(user_id,employee_code,prefix,firstname,lastname,position_name,employment_status) VALUES(?,?,'นาย',?,?,'ครู','ปฏิบัติงาน')",
      [userId, `QPD${index}${token}`, `QA${index}`, lastname],
    );
  }
  const [[actor]] = await db.query("SELECT id,session_version FROM users WHERE id=?", [fixture.userIds[0]]);
  const payload = Buffer.from(JSON.stringify({ accountType: "staff", issuedAt: Date.now(), sessionVersion: Number(actor.session_version), userId: Number(actor.id) })).toString("base64url");
  const signature = createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex");
  browser = await chromium.launch();
  const context = await browser.newContext();
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: `${payload}.${signature}` }]);
  const page = await context.newPage();
  for (const route of ["/work/new", "/incoming-documents/new"]) {
    const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200);
    const search = page.getByRole("searchbox", { name: "ค้นหาผู้รับผิดชอบ" });
    await search.waitFor();
    const picker = search.locator("../..");
    await search.fill(`Picker ${token}`);
    const boxes = picker.locator('input[type="checkbox"]');
    assert.equal(await boxes.count(), 2, "the search must isolate the two assignee fixtures");
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    const ids = [await boxes.nth(0).inputValue(), await boxes.nth(1).inputValue()];
    await search.fill("NO_MATCH_REGRESSION");
    const form = page.locator("form").filter({ has: search });
    assert.deepEqual(await form.evaluate(el => new FormData(el).getAll("assigneeIds")), ids);
    await search.fill("");
    for (const id of ids) assert.ok(await boxes.filter({ visible: true }).locator(`xpath=self::input[@value='${id}']`).isChecked());
    await picker.locator(`input[type="checkbox"][value="${ids[0]}"]`).uncheck();
    assert.deepEqual(await form.evaluate(el => new FormData(el).getAll("assigneeIds")), [ids[1]]);
    console.log(JSON.stringify({ route, assigneeSelection: "passed" }));
  }
  const [group] = await db.execute(
    "INSERT INTO work_groups(code,name_th,is_active) VALUES(?,?,FALSE)",
    [`QAW${token}`, `QA กลุ่มงานเดิม ${token}`],
  );
  fixture.workGroupId = Number(group.insertId);
  const [document] = await db.execute(
    `INSERT INTO incoming_documents(receipt_year_buddhist,receipt_number,received_on,subject,work_group_id,created_by_user_id,updated_by_user_id)
     VALUES(2599,?,'2056-01-01',?,?,?,?)`,
    [Number.parseInt(token.slice(0, 8), 16) + 1, `QA หนังสือเดิม ${token}`, fixture.workGroupId, fixture.userIds[0], fixture.userIds[0]],
  );
  fixture.documentId = Number(document.insertId);
  await db.execute(
    "INSERT INTO incoming_document_assignees(incoming_document_id,user_id,assigned_by_user_id) VALUES(?,?,?)",
    [fixture.documentId, fixture.userIds[1], fixture.userIds[0]],
  );
  const [work] = await db.execute(
    "INSERT INTO work_items(work_group_id,title,created_by_user_id,updated_by_user_id) VALUES(?,?,?,?)",
    [fixture.workGroupId, `QA งานเดิม ${token}`, fixture.userIds[0], fixture.userIds[0]],
  );
  fixture.workItemId = Number(work.insertId);
  await db.execute(
    "INSERT INTO work_item_assignees(work_item_id,user_id,assigned_by_user_id) VALUES(?,?,?)",
    [fixture.workItemId, fixture.userIds[1], fixture.userIds[0]],
  );
  for (const [route, fieldName, newValue] of [
    [`/incoming-documents/${fixture.documentId}`, "subject", `QA หนังสือแก้ไข ${token}`],
    [`/work/${fixture.workItemId}`, "title", `QA งานแก้ไข ${token}`],
  ]) {
    await page.goto(`${baseUrl}${route}`, { waitUntil: "load" });
    await page.locator("details").filter({ has: page.locator(`input[name="${fieldName}"]`) }).locator("summary").click();
    const form = page.locator("form").filter({ has: page.locator(`input[name="${fieldName}"]`) });
    assert.equal(await form.locator('[name="workGroupId"]').inputValue(), String(fixture.workGroupId));
    await form.locator(`[name="${fieldName}"]`).fill(newValue);
    const loaded = page.waitForEvent("load", { timeout: 7000 });
    const alertShown = form.getByRole("alert").waitFor({ timeout: 7000 });
    await form.getByRole("button", { name: "บันทึกการแก้ไข" }).click();
    await Promise.race([
      loaded,
      alertShown,
    ]);
    if (await form.getByRole("alert").count()) {
      throw new Error(`WORK_FORM_ERROR:${route}:${await form.getByRole("alert").textContent()}`);
    }
    const table = fieldName === "subject" ? "incoming_documents" : "work_items";
    const id = fieldName === "subject" ? fixture.documentId : fixture.workItemId;
    const [[saved]] = await db.query(`SELECT ${fieldName},work_group_id FROM ${table} WHERE id=?`, [id]);
    assert.equal(saved[fieldName], newValue);
    assert.equal(Number(saved.work_group_id), fixture.workGroupId);
    console.log(JSON.stringify({ route, inactiveHistoricalGroupEdit: "passed" }));
  }
  for (const route of ["/work/new", "/incoming-documents/new"]) {
    await page.goto(`${baseUrl}${route}`, { waitUntil: "load" });
    assert.equal(await page.locator(`[name="workGroupId"] option[value="${fixture.workGroupId}"]`).count(), 0);
  }
  for (const route of ["/work", "/work/archive", "/incoming-documents"]) {
    await page.goto(`${baseUrl}${route}`, { waitUntil: "load" });
    assert.equal(await page.locator(`[name="groupId"] option[value="${fixture.workGroupId}"]`).count(), 1);
  }
  await page.goto(`${baseUrl}/calendar?month=2026-09&announcementQ=NO_MATCH_REGRESSION&announcementPage=999`);
  const clear = await page.getByRole("link", { name: "ล้างค้นหา" }).getAttribute("href");
  const target = new URL(clear, page.url());
  assert.equal(target.searchParams.has("announcementQ"), false);
  assert.equal(target.searchParams.has("announcementPage"), false);
  assert.equal(target.searchParams.get("month"), "2026-09");
  assert.ok(await page.getByRole("link", { name: "กลับหน้าก่อนหน้า" }).isVisible());
  console.log(JSON.stringify({ announcementNavigation: "passed", fixtureDatabase: "isolated_test", mutations: "fixture-only" }));
} finally {
  await browser?.close();
  if (fixture.workItemId) {
    await db.execute("DELETE FROM work_item_assignees WHERE work_item_id=?", [fixture.workItemId]);
    await db.execute("DELETE FROM work_items WHERE id=?", [fixture.workItemId]);
  }
  if (fixture.documentId) await db.execute("DELETE FROM incoming_documents WHERE id=?", [fixture.documentId]);
  if (fixture.workGroupId) await db.execute("DELETE FROM work_groups WHERE id=?", [fixture.workGroupId]);
  if (fixture.userIds.length) {
    await db.query("DELETE FROM audit_logs WHERE actor_user_id IN (?)", [fixture.userIds]);
    await db.query("DELETE FROM teachers WHERE user_id IN (?)", [fixture.userIds]);
    await db.query("DELETE FROM users WHERE id IN (?)", [fixture.userIds]);
  }
  await db.end();
  console.log(JSON.stringify({ predeployFixtureCleanup: "complete" }));
}
