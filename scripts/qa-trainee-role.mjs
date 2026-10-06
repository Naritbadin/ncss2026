import { randomBytes, createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";
import { chromium } from "@playwright/test";
nextEnv.loadEnvConfig(process.cwd());
const url = new URL(process.env.DATABASE_URL);
if (url.pathname !== "/ncss2026_dev" || !["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("QA_DEV_TUNNEL_ONLY");
const base = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw new Error("QA_LOCAL_ONLY");
const db = await mysql.createConnection(url.toString());
let id;
try {
  const [created] = await db.execute(`INSERT INTO users(username,password_hash,firstname,lastname,role) VALUES(?,?,'ทดสอบระบบ','นักศึกษาฝึกสอน','trainee')`, ["qa_trainee_" + randomBytes(8).toString("hex"), "disabled-qa-password-" + randomBytes(32).toString("hex")]);
  id = created.insertId;
  await db.execute(`INSERT INTO teachers(user_id,firstname,lastname,position_name,training_starts_on,training_ends_on) VALUES(?,'ทดสอบระบบ','นักศึกษาฝึกสอน','นักศึกษาฝึกสอน',DATE_SUB(CURRENT_DATE(),INTERVAL 1 DAY),DATE_ADD(CURRENT_DATE(),INTERVAL 7 DAY))`, [id]);
  const [rooms] = await db.query(`SELECT c.id,
    EXISTS(SELECT 1 FROM classroom_advisors ca WHERE ca.classroom_id=c.id AND ca.is_primary=TRUE) has_primary
    FROM classrooms c INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=1
    ORDER BY has_primary DESC,c.id LIMIT 1`);
  if (rooms[0]) await db.execute(
    `INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary) VALUES(?,?,?)`,
    [rooms[0].id, id, !rooms[0].has_primary],
  );
  const code = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["scripts/qa-ui-roles.mjs"], { stdio: "inherit", env: { ...process.env, QA_ROLE: "trainee", QA_TRAINEE_ID: String(id), QA_CAPTURE: "0", QA_RELEASE_MATRIX: "1" } });
    child.on("error", reject); child.on("exit", resolve);
  });
  if (code !== 0) throw new Error("TRAINEE_UI_QA_FAILED");
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const payload = Buffer.from(JSON.stringify({ accountType: "staff", issuedAt: Date.now(), sessionVersion: 0, userId: id })).toString("base64url");
    await context.addCookies([{ name: "ncss_session", url: base, value: `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}` }]);
    await db.execute(`UPDATE teachers SET training_ends_on=DATE_SUB(CURRENT_DATE(),INTERVAL 1 DAY) WHERE user_id=?`, [id]);
    const page = await context.newPage(); await page.goto(`${base}/teacher`);
    if (!page.url().includes("/inactive")) throw new Error("EXPIRED_TRAINEE_NOT_BLOCKED");
    const download = await context.request.get(`${base}/incoming-documents/attachments/1`);
    if (download.status() !== 403) throw new Error("EXPIRED_TRAINEE_DOWNLOAD_NOT_BLOCKED");
    console.log("Trainee placement expiry and private download denial passed");
  } finally { await browser.close(); }
} finally {
  if (id) {
    for (const [table, column] of [["classroom_advisors", "teacher_user_id"], ["announcement_daily_dismissals", "staff_user_id"], ["calendar_event_daily_dismissals", "staff_user_id"], ["work_item_daily_dismissals", "staff_user_id"]]) await db.execute(`DELETE FROM ${table} WHERE ${column}=?`, [id]);
    await db.execute(`DELETE FROM teachers WHERE user_id=?`, [id]);
    await db.execute(`DELETE FROM users WHERE id=?`, [id]);
  }
  await db.end();
}
