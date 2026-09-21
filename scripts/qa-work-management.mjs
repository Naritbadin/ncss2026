import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const baseUrl = process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3000";
const parsedBaseUrl = new URL(baseUrl);
if (!["127.0.0.1", "localhost"].includes(parsedBaseUrl.hostname)) throw new Error("QA_LOCALHOST_ONLY");
if (!process.env.AUTH_SECRET) throw new Error("AUTH_SECRET is required");

const databaseUrl = new URL(process.env.DATABASE_URL);
if (databaseUrl.pathname !== "/ncss2026_dev" || !["localhost", "127.0.0.1"].includes(databaseUrl.hostname)) throw new Error("QA_DEV_TUNNEL_ONLY");
databaseUrl.searchParams.delete("ssl-mode");
const pool = mysql.createPool({ connectionLimit: 2, namedPlaceholders: true, uri: databaseUrl.toString() });
let workItemId = null;
let documentId = null;
let browser;

function sessionCookie(account) {
  const payload = Buffer.from(JSON.stringify({ accountType: "staff", issuedAt: Date.now(), sessionVersion: Number(account.session_version), userId: Number(account.id) }), "utf8").toString("base64url");
  return `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}`;
}

async function closePopup(page) {
  // Popup dismissal persistence has its own regression; don't change the real
  // admin account's daily dismissal records in this lifecycle-only fixture.
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close()));
}

try {
  const [[adminRows], [groupRows], [assigneeRows]] = await Promise.all([
    pool.execute("SELECT id,session_version FROM users WHERE role='admin' AND deleted_at IS NULL ORDER BY id LIMIT 1"),
    pool.execute("SELECT id FROM work_groups WHERE is_active=1 ORDER BY sort_order,id LIMIT 1"),
    pool.execute("SELECT id FROM users WHERE role IN ('teacher','trainee') AND deleted_at IS NULL ORDER BY id LIMIT 1"),
  ]);
  const admin = adminRows[0];
  const group = groupRows[0];
  const assignee = assigneeRows[0];
  if (!admin || !group || !assignee) throw new Error("QA_FIXTURE_REQUIREMENTS_MISSING");
  const title = `งานทดสอบ Milestone 5 ${Date.now()}`;
  const [[receiptRow]] = await pool.execute("SELECT COALESCE(MAX(receipt_number),0)+1 next_number FROM incoming_documents WHERE receipt_year_buddhist=2569");
  const [documentResult] = await pool.execute(
    `INSERT INTO incoming_documents(receipt_year_buddhist,receipt_number,received_on,document_number,document_date,subject,sender,work_group_id,note,created_by_user_id,updated_by_user_id)
     VALUES(2569,:receiptNumber,'2026-09-02','QA-M5','2026-09-02',:title,'ระบบทดสอบ',:groupId,'ลบอัตโนมัติหลังทดสอบ',:adminId,:adminId)`,
    { adminId: admin.id, groupId: group.id, receiptNumber: receiptRow.next_number, title },
  );
  documentId = Number(documentResult.insertId);
  const [workResult] = await pool.execute(
    `INSERT INTO work_items(incoming_document_id,work_group_id,title,details,starts_on,ends_on,show_on_calendar,created_by_user_id,updated_by_user_id)
     VALUES(:documentId,:groupId,:title,'ใช้ตรวจสอบ workflow งาน','2026-09-02','2026-09-03',1,:adminId,:adminId)`,
    { adminId: admin.id, documentId, groupId: group.id, title },
  );
  workItemId = Number(workResult.insertId);
  await pool.execute("INSERT INTO work_item_assignees(work_item_id,user_id,assigned_by_user_id) VALUES(:workItemId,:userId,:adminId)", { adminId: admin.id, userId: assignee.id, workItemId });

  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { height: 900, width: 1440 } });
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: sessionCookie(admin) }]);
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto(`${baseUrl}/work/${workItemId}`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: title, level: 1 }).waitFor();
  await closePopup(page);
  const workEditor = page.locator("details").filter({ hasText: "แก้ไขรายละเอียดและผู้รับผิดชอบ" });
  if (await workEditor.evaluate((element) => element.open)) throw new Error("QA_WORK_EDITOR_OPEN_BY_DEFAULT");
  await workEditor.locator("summary").click();
  await workEditor.getByRole("button", { name: "บันทึกการแก้ไข" }).waitFor();
  await workEditor.locator("summary").click();
  await page.getByRole("button", { name: "ทำเครื่องหมายว่าสำเร็จ" }).click();
  await page.getByText("ซ่อนจากหน้าแรกและปฏิทินแล้ว").waitFor();
  await page.goto(`${baseUrl}/work/archive?q=${encodeURIComponent(title)}`, { waitUntil: "networkidle" });
  await closePopup(page);
  await page.getByText(title, { exact: true }).waitFor();
  await page.goto(`${baseUrl}/work/${workItemId}`, { waitUntil: "networkidle" });
  await closePopup(page);
  await page.getByRole("button", { name: "นำกลับมาแสดง" }).click();
  await page.getByText("นำงานกลับมาแสดงแล้ว").waitFor();
  await closePopup(page);
  await page.getByRole("button", { name: "เปิดงานอีกครั้ง" }).click();
  await page.getByText("กำลังดำเนินการ", { exact: true }).first().waitFor();
  await closePopup(page);
  await page.getByRole("button", { name: "ลบงาน", exact: true }).click();
  await page.waitForURL(/\/work$/);
  if (await page.getByText(title, { exact: true }).count()) throw new Error("QA_WORK_NOT_DELETED");
  workItemId = null;
  console.log("work-management status, archive, and admin deletion QA passed");
} finally {
  if (browser) await browser.close();
  if (workItemId) {
    await pool.execute("DELETE FROM work_item_assignees WHERE work_item_id=:id", { id: workItemId });
    await pool.execute("DELETE FROM work_items WHERE id=:id", { id: workItemId });
  }
  if (documentId) await pool.execute("DELETE FROM incoming_documents WHERE id=:id", { id: documentId });
  await pool.end();
}
