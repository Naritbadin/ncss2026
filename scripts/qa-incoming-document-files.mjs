import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";
import { existsSync } from "node:fs";
import { unlink } from "node:fs/promises";
import { join } from "node:path";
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
let documentId = null;
let storageKeys = [];
let browser;

function sessionCookie(account) {
  const payload = Buffer.from(JSON.stringify({ accountType: "staff", issuedAt: Date.now(), sessionVersion: Number(account.session_version), userId: Number(account.id) }), "utf8").toString("base64url");
  return `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}`;
}

async function downloadSize(download) {
  const stream = await download.createReadStream();
  let size = 0;
  for await (const chunk of stream) size += chunk.length;
  return size;
}

try {
  const [[adminRows], [teacherRows], [groupRows]] = await Promise.all([
    pool.execute("SELECT id,session_version FROM users WHERE role='admin' AND deleted_at IS NULL ORDER BY id LIMIT 1"),
    pool.execute("SELECT id,session_version FROM users WHERE role IN ('teacher','trainee') AND deleted_at IS NULL ORDER BY id LIMIT 1"),
    pool.execute("SELECT id FROM work_groups WHERE is_active=1 ORDER BY sort_order,id LIMIT 1"),
  ]);
  const admin = adminRows[0];
  const teacher = teacherRows[0];
  const group = groupRows[0];
  if (!admin || !teacher || !group) throw new Error("QA_FIXTURE_REQUIREMENTS_MISSING");

  browser = await chromium.launch();
  const adminContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await adminContext.addCookies([{ name: "ncss_session", url: baseUrl, value: sessionCookie(admin) }]);
  const adminPage = await adminContext.newPage();
  adminPage.on("dialog", (dialog) => dialog.accept());
  const subject = `QA หนังสือแนบ ${Date.now()}`;
  await adminPage.goto(`${baseUrl}/incoming-documents/new`, { waitUntil: "networkidle" });
  await adminPage.locator("input[name=receivedOn]").fill("2026-09-02");
  await adminPage.locator("select[name=workGroupId]").selectOption(String(group.id));
  await adminPage.locator("input[name=subject]").fill(subject);
  await adminPage.locator(`input[type=checkbox][value="${teacher.id}"]`).check();
  await adminPage.locator("input[name=attachments]").setInputFiles({
    buffer: Buffer.from("%PDF-1.7\nQA attachment"),
    mimeType: "application/pdf",
    name: "หนังสือทดสอบ.pdf",
  });
  await adminPage.getByText(/เลือก 1 ไฟล์ · รวม/).waitFor();
  await Promise.all([
    adminPage.waitForURL(/\/incoming-documents\/\d+$/),
    adminPage.getByRole("button", { name: "รับหนังสือ" }).click(),
  ]);
  documentId = Number(new URL(adminPage.url()).pathname.split("/").at(-1));
  await adminPage.getByRole("heading", { name: "รายละเอียดหนังสือเข้า" }).waitFor();
  await adminPage.getByText("หนังสือทดสอบ.pdf", { exact: true }).waitFor();
  const documentEditor = adminPage.locator("details").filter({ hasText: "แก้ไขข้อมูลหนังสือและเพิ่มไฟล์แนบ" });
  if (await documentEditor.evaluate((element) => element.open)) throw new Error("QA_DOCUMENT_EDITOR_OPEN_BY_DEFAULT");
  await documentEditor.locator("summary").click();
  await documentEditor.getByLabel("ไฟล์หนังสือ/เอกสารแนบ").waitFor();
  await documentEditor.locator("summary").click();
  const download = await (async () => {
    const event = adminPage.waitForEvent("download");
    await adminPage.getByRole("link", { name: "ดาวน์โหลด" }).click();
    return event;
  })();
  if ((await downloadSize(download)) === 0) throw new Error("QA_DOWNLOAD_EMPTY");

  await adminPage.goto(`${baseUrl}/work/new?documentId=${documentId}`, { waitUntil: "networkidle" });
  await adminPage.getByText(/ระบบเลือกผู้รับผิดชอบจากหนังสือเข้าให้แล้ว/).waitFor();
  if (!(await adminPage.locator(`input[type=checkbox][value="${teacher.id}"]`).isChecked())) throw new Error("QA_ASSIGNEE_NOT_COPIED");

  const teacherContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await teacherContext.addCookies([{ name: "ncss_session", url: baseUrl, value: sessionCookie(teacher) }]);
  const teacherPage = await teacherContext.newPage();
  await teacherPage.goto(`${baseUrl}/incoming-documents/${documentId}`, { waitUntil: "networkidle" });
  await teacherPage.getByText(subject, { exact: true }).waitFor();
  if (await teacherPage.locator("details").filter({ hasText: "แก้ไขข้อมูลหนังสือและเพิ่มไฟล์แนบ" }).count()) throw new Error("QA_TEACHER_DOCUMENT_EDITOR_VISIBLE");
  const teacherDownload = await (async () => {
    const event = teacherPage.waitForEvent("download");
    await teacherPage.getByRole("link", { name: "ดาวน์โหลด" }).click();
    return event;
  })();
  if ((await downloadSize(teacherDownload)) === 0) throw new Error("QA_TEACHER_DOWNLOAD_EMPTY");
  await teacherContext.close();

  await adminPage.goto(`${baseUrl}/incoming-documents/${documentId}`, { waitUntil: "networkidle" });
  const [attachmentRows] = await pool.execute("SELECT storage_key FROM incoming_document_attachments WHERE incoming_document_id=:documentId", { documentId });
  storageKeys = attachmentRows.map((row) => row.storage_key);
  const storagePaths = storageKeys.map((key) => join(process.cwd(), ".local", "uploads", key));
  await adminPage.getByRole("button", { name: "ลบหนังสือเข้า", exact: true }).click();
  await adminPage.waitForURL(/\/incoming-documents(?:\?deleted=1)?$/);
  if (await adminPage.getByText(subject, { exact: true }).count()) throw new Error("QA_DOCUMENT_NOT_DELETED");
  if (storagePaths.some((path) => existsSync(path))) throw new Error("QA_ATTACHMENT_NOT_DELETED");
  documentId = null;
  console.log("incoming-document attachment, assignment, and admin deletion QA passed");
} finally {
  if (browser) await browser.close();
  if (documentId) {
    const [rows] = await pool.execute("SELECT storage_key FROM incoming_document_attachments WHERE incoming_document_id=:documentId", { documentId });
    storageKeys = rows.map((row) => row.storage_key);
    await pool.execute("DELETE FROM incoming_documents WHERE id=:documentId", { documentId });
    for (const key of storageKeys) await unlink(join(process.cwd(), ".local", "uploads", key)).catch(() => undefined);
  }
  await pool.end();
}
