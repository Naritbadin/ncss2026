import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdir, rename, rmdir, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";
import { chromium } from "@playwright/test";
nextEnv.loadEnvConfig(process.cwd());
const url = new URL(process.env.DATABASE_URL);
if (url.pathname !== "/ncss2026_dev" || !["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("QA_DEV_TUNNEL_ONLY");
const base = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw new Error("QA_LOCAL_ONLY");
const db = await mysql.createConnection(url.toString());
const prefix = "QA-hardening-" + randomBytes(6).toString("hex");
const root = resolve(process.env.UPLOAD_ROOT || ".local/uploads");
let groupId, userId, browser, faultPath, page;
const fileKeys = new Set();
const pdf = (name) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7\nQA\n%%EOF") });
function cookie(id, version = 0) {
  const body = Buffer.from(JSON.stringify({ accountType: "staff", issuedAt: Date.now(), sessionVersion: version, userId: id })).toString("base64url");
  return `${body}.${createHmac("sha256", process.env.AUTH_SECRET).update(body).digest("hex")}`;
}
async function go(page, path) {
  const response = await page.goto(base + path, { waitUntil: "networkidle" });
  assert.equal(response.status(), 200, path);
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close()));
}
async function openDocumentEditor(page) {
  const editor = page.locator("details").filter({ hasText: "แก้ไขข้อมูลหนังสือและเพิ่มไฟล์แนบ" });
  if (!(await editor.evaluate((element) => element.open))) await editor.locator("summary").click();
  await editor.locator("form").waitFor();
  return editor;
}
try {
  const [[admin]] = await db.query(`SELECT id,session_version FROM users WHERE role='admin' AND deleted_at IS NULL ORDER BY id LIMIT 1`);
  const [user] = await db.execute(`INSERT INTO users(username,password_hash,firstname,lastname,role) VALUES(?,?,'QA','Work member','teacher')`, [prefix, randomBytes(32).toString("hex")]); userId = user.insertId;
  await db.execute(`INSERT INTO teachers(user_id,firstname,lastname) VALUES(?,'QA','Work member')`, [userId]);
  const [group] = await db.execute(`INSERT INTO work_groups(code,name_th) VALUES(?,?)`, [prefix, prefix]); groupId = group.insertId;
  const [[max]] = await db.query(`SELECT COALESCE(MAX(receipt_number),0) n FROM incoming_documents WHERE receipt_year_buddhist=2642`);
  const docs = Array.from({ length: 301 }, (_, i) => [2642, Number(max.n) + i + 1, "2099-01-01", `${prefix}-${i}`, groupId, admin.id, admin.id]);
  await db.query(`INSERT INTO incoming_documents(receipt_year_buddhist,receipt_number,received_on,subject,work_group_id,created_by_user_id,updated_by_user_id) VALUES ?`, [docs]);
  const [[source]] = await db.execute(`SELECT id FROM incoming_documents WHERE work_group_id=? ORDER BY id LIMIT 1`, [groupId]);
  const [[oldMax]] = await db.query(`SELECT COALESCE(MAX(receipt_number),0) n FROM incoming_documents WHERE receipt_year_buddhist=2543`);
  await db.execute(`UPDATE incoming_documents SET received_on='2000-01-01',receipt_year_buddhist=2543,receipt_number=? WHERE id=?`, [Number(oldMax.n) + 1, source.id]);
  const works = Array.from({ length: 251 }, (_, i) => [source.id, groupId, `${prefix}-work-${i}`, admin.id, admin.id]);
  await db.query(`INSERT INTO work_items(incoming_document_id,work_group_id,title,created_by_user_id,updated_by_user_id) VALUES ?`, [works]);
  const [[work]] = await db.execute(`SELECT id FROM work_items WHERE work_group_id=? ORDER BY id LIMIT 1`, [groupId]);
  await db.execute(`INSERT INTO work_item_assignees(work_item_id,user_id,assigned_by_user_id) VALUES(?,?,?)`, [work.id, admin.id, admin.id]);
  await db.execute(`UPDATE work_items SET starts_on=CURRENT_DATE(),ends_on=DATE_ADD(CURRENT_DATE(),INTERVAL 1 DAY),show_on_calendar=1 WHERE id=?`, [work.id]);
  browser = await chromium.launch();
  const adminContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await adminContext.addCookies([{ name: "ncss_session", url: base, value: cookie(admin.id, admin.session_version) }]);
  page = await adminContext.newPage(); page.on("dialog", (dialog) => dialog.accept());
  await go(page, `/work/${work.id}`);
  assert.equal(await page.locator("select[name=incomingDocumentId]").inputValue(), String(source.id));
  const workEditor = page.locator("details").filter({ hasText: "แก้ไขรายละเอียดและผู้รับผิดชอบ" });
  assert.equal(await workEditor.evaluate((element) => element.open), false, "Work editor starts collapsed");
  await workEditor.locator("summary").click();
  await workEditor.locator(`input[type=checkbox][value="${admin.id}"]`).uncheck();
  await page.getByRole("button", { name: "บันทึกการแก้ไข" }).click();
  await page.getByText("กรุณาเลือกผู้รับผิดชอบอย่างน้อยหนึ่งคน", { exact: true }).waitFor({ timeout: 10000 });
  console.log("PASS: validation feedback returns and releases the submit button");
  await workEditor.locator(`input[type=checkbox][value="${admin.id}"]`).check();
  await page.locator("input[name=title]").fill(prefix + " edited");
  await page.getByRole("button", { name: "บันทึกการแก้ไข" }).click();
  await page.getByText("บันทึกการแก้ไขงานแล้ว", { exact: true }).waitFor({ timeout: 10000 });
  const [[saved]] = await db.execute(`SELECT incoming_document_id FROM work_items WHERE id=?`, [work.id]); assert.equal(saved.incoming_document_id, source.id);
  console.log("PASS: work edit feedback and preserved old document link");
  for (const [path, count] of [["incoming-documents", 301], ["work/archive", 251]]) {
    await go(page, `/${path}?groupId=${groupId}&page=${Math.ceil(count / 25)}`);
    assert.match(await page.locator("body").innerText(), new RegExp(`จากทั้งหมด\\s*${count}`));
  }
  console.log("PASS: pagination beyond 250 documents and works");
  await go(page, `/incoming-documents/${source.id}`);
  const sourceEditor = await openDocumentEditor(page);
  await sourceEditor.locator("select[name=urgency]").selectOption("most_urgent");
  await sourceEditor.locator("input[name=attachments]").setInputFiles(Array.from({ length: 9 }, (_, i) => pdf(`sample-${i}.pdf`)));
  await sourceEditor.getByRole("button", { name: "บันทึกการแก้ไข", exact: true }).click();
  await page.getByText("บันทึกการแก้ไขหนังสือเข้าแล้ว", { exact: true }).waitFor();
  const second = await adminContext.newPage();
  await Promise.all([go(page, `/incoming-documents/${source.id}`), go(second, `/incoming-documents/${source.id}`)]);
  const [pageEditor, secondEditor] = await Promise.all([openDocumentEditor(page), openDocumentEditor(second)]);
  await pageEditor.locator("input[name=attachments]").setInputFiles(pdf("concurrent-a.pdf"));
  await secondEditor.locator("input[name=attachments]").setInputFiles(pdf("concurrent-b.pdf"));
  await Promise.all([pageEditor.getByRole("button", { name: "บันทึกการแก้ไข", exact: true }).click(), secondEditor.getByRole("button", { name: "บันทึกการแก้ไข", exact: true }).click()]);
  const uploadOutcome = /บันทึกการแก้ไขหนังสือเข้าแล้ว|หนังสือหนึ่งฉบับมีไฟล์แนบรวมได้ไม่เกิน 10 ไฟล์/;
  await Promise.all([page.getByText(uploadOutcome).waitFor(), second.getByText(uploadOutcome).waitFor()]);
  const [files] = await db.execute(`SELECT id,storage_key FROM incoming_document_attachments WHERE incoming_document_id=?`, [source.id]);
  files.forEach((file) => fileKeys.add(file.storage_key)); assert.equal(files.length, 10);
  assert.match((await page.locator("body").innerText()) + (await second.locator("body").innerText()), /ไม่เกิน 10 ไฟล์/);
  console.log("PASS: concurrent uploads enforce the total file quota");
  await second.close();
  await go(page, `/incoming-documents/${source.id}`);
  const invalidFileEditor = await openDocumentEditor(page);
  await invalidFileEditor.locator("input[name=attachments]").setInputFiles({ name: "fake.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from([80, 75, 3, 4, 0, 0, 0, 0]) });
  await invalidFileEditor.getByRole("button", { name: "บันทึกการแก้ไข", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "โครงสร้างไฟล์เสีย" }).waitFor();
  const member = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await member.addCookies([{ name: "ncss_session", url: base, value: cookie(userId) }]);
  assert.equal((await member.request.get(`${base}/incoming-documents/attachments/${files[0].id}`)).status(), 404);
  await go(page, `/work/groups?groupId=${groupId}`);
  await page.locator(`input[name=assigneeIds][value="${userId}"]`).check();
  await page.getByRole("button", { name: "บันทึกสมาชิก" }).click();
  await page.getByText("บันทึกสมาชิกกลุ่มงานแล้ว", { exact: true }).waitFor();
  assert.equal((await member.request.get(`${base}/incoming-documents/attachments/${files[0].id}`)).status(), 200);
  const memberPage = await member.newPage();
  await memberPage.goto(base + "/teacher", { waitUntil: "networkidle" });
  await memberPage.locator("dialog[open]").getByText(prefix + " edited", { exact: true }).waitFor();
  await memberPage.getByRole("button", { name: "ปิดสำหรับวันนี้", exact: true }).last().click();
  await memberPage.waitForFunction(() => !document.querySelector("dialog[open]"));
  await memberPage.reload({ waitUntil: "networkidle" });
  assert.equal(await memberPage.locator("dialog[open]").getByText(prefix + " edited", { exact: true }).count(), 0);
  console.log("PASS: invalid Word rejection, group access and popup daily dismissal");
  // Force a real filesystem deletion failure without changing permissions outside this fixture.
  await db.execute(`DELETE FROM work_items WHERE work_group_id=?`, [groupId]);
  faultPath = join(root, files[0].storage_key); await rename(faultPath, faultPath + ".hold"); await mkdir(faultPath);
  await go(page, `/incoming-documents/${source.id}`);
  await page.getByRole("button", { name: "ลบหนังสือเข้า", exact: true }).click();
  await page.waitForURL(/cleanup=pending/);
  const [[pending]] = await db.query(`SELECT COUNT(*) n FROM upload_cleanup_jobs WHERE storage_key=?`, [files[0].storage_key]); assert.equal(pending.n, 1);
  await rmdir(faultPath); await rename(faultPath + ".hold", faultPath); faultPath = null;
  await go(page, "/admin/data-health");
  await page.getByRole("button", { name: "ลองลบไฟล์ที่ค้างอีกครั้ง" }).click();
  await page.getByText("ตรวจและลบไฟล์ที่ค้างในรอบนี้แล้ว", { exact: true }).waitFor();
  await page.getByRole("heading", { name: /ไฟล์รอลบถาวร/ }).waitFor({ state: "hidden" });
  const [[remaining]] = await db.query(`SELECT COUNT(*) n FROM upload_cleanup_jobs WHERE storage_key=?`, [files[0].storage_key]); assert.equal(remaining.n, 0);
  console.log("PASS: old links, 301 documents/251 archived works, concurrent quota, Word rejection, urgency, group access, work popup dismissal, durable deletion retry");
} catch (error) {
  if (page && !page.isClosed()) {
    const [saved] = await db.execute(`SELECT title FROM work_items WHERE work_group_id=? AND title LIKE ?`, [groupId, prefix + " edited"]);
    console.error(JSON.stringify({ saved: saved.length, url: page.url(), title: await page.title(), buttons: await page.getByRole("button").allTextContents(), states: await page.locator('form [role="alert"],form [role="status"]').allTextContents(), invalid: await page.locator("input,select").evaluateAll((inputs) => inputs.filter((input) => !input.validity.valid).map((input) => ({ name: input.name, message: input.validationMessage }))) }));
  }
  throw error;
} finally {
  if (browser) await browser.close();
  if (faultPath) { await rmdir(faultPath).catch(() => {}); await rename(faultPath + ".hold", faultPath).catch(() => {}); }
  if (groupId) {
    const [files] = await db.execute(`SELECT a.storage_key FROM incoming_document_attachments a INNER JOIN incoming_documents d ON d.id=a.incoming_document_id WHERE d.work_group_id=?`, [groupId]); files.forEach((file) => fileKeys.add(file.storage_key));
    await db.execute(`DELETE FROM work_items WHERE work_group_id=?`, [groupId]);
    await db.execute(`DELETE FROM incoming_documents WHERE work_group_id=?`, [groupId]);
    await db.execute(`DELETE FROM work_groups WHERE id=?`, [groupId]);
  }
  for (const key of fileKeys) { await unlink(join(root, key)).catch(() => {}); await db.execute(`DELETE FROM upload_cleanup_jobs WHERE storage_key=?`, [key]); }
  if (userId) {
    await db.execute(`DELETE FROM announcement_daily_dismissals WHERE staff_user_id=?`, [userId]);
    await db.execute(`DELETE FROM calendar_event_daily_dismissals WHERE staff_user_id=?`, [userId]);
    await db.execute(`DELETE FROM teachers WHERE user_id=?`, [userId]);
    await db.execute(`DELETE FROM users WHERE id=?`, [userId]);
  }
  await db.end();
}
