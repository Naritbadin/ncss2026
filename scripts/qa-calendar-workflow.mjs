import { chromium } from "@playwright/test";
import { createHmac, randomBytes } from "node:crypto";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());
const baseUrl = process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3000";
if (!["127.0.0.1", "localhost"].includes(new URL(baseUrl).hostname)) throw new Error("QA_LOCALHOST_ONLY");
if (!process.env.AUTH_SECRET) throw new Error("AUTH_SECRET_REQUIRED");
const databaseUrl = new URL(process.env.INTEGRATION_DATABASE_URL);
if (!/^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(databaseUrl.pathname)
  || !["127.0.0.1", "localhost"].includes(databaseUrl.hostname)) throw new Error("TEST_DATABASE_REQUIRED");
databaseUrl.searchParams.delete("ssl-mode");
const pool = mysql.createPool({ connectionLimit: 2, namedPlaceholders: true, uri: databaseUrl.toString() });
const createdEventIds = [];
const fixture = { adminId: null, classroomId: null, groupId: null, studentAccountId: null, studentId: null };
let workItemId = null;
let browser;

function sessionCookie(account, accountType) {
  const payload = Buffer.from(JSON.stringify({
    accountType,
    issuedAt: Date.now(),
    sessionVersion: Number(account.session_version),
    userId: Number(account.id),
  }), "utf8").toString("base64url");
  return `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}`;
}

try {
  const marker = randomBytes(5).toString("hex");
  const [[year]] = await pool.query("SELECT id,starts_on FROM academic_years WHERE is_active=TRUE LIMIT 1");
  if (!year) throw new Error("TEST_ACTIVE_YEAR_REQUIRED");
  const [adminResult] = await pool.execute(
    "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(:username,:password,'นาย','QA','Calendar','admin')",
    { password: `disabled-${randomBytes(24).toString("hex")}`, username: `qa_calendar_admin_${marker}` },
  );
  fixture.adminId = Number(adminResult.insertId);
  const admin = { id: fixture.adminId, session_version: 0 };
  const [roomResult] = await pool.execute(
    "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(:yearId,'ม.1',96,'ม.1/96')",
    { yearId: year.id },
  );
  fixture.classroomId = Number(roomResult.insertId);
  const studentCode = `QC${marker}`.slice(0, 15);
  const [studentResult] = await pool.execute(
    `INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code)
     VALUES(:studentCode,'เด็กหญิง','QA','Calendar','ม.1',96,:adminId,'กำลังศึกษา','studying')`,
    { adminId: fixture.adminId, studentCode },
  );
  fixture.studentId = Number(studentResult.insertId);
  await pool.execute(
    `INSERT INTO student_enrollments(student_id,academic_year_id,classroom_id,student_number,status,enrolled_at)
     VALUES(:studentId,:yearId,:classroomId,96,'กำลังศึกษา',:startsOn)`,
    { classroomId: fixture.classroomId, startsOn: year.starts_on, studentId: fixture.studentId, yearId: year.id },
  );
  const [studentAccountResult] = await pool.execute(
    "INSERT INTO student_accounts(student_id,username,password_hash,force_password_change) VALUES(:studentId,:username,:password,FALSE)",
    { password: `disabled-${randomBytes(24).toString("hex")}`, studentId: fixture.studentId, username: studentCode },
  );
  fixture.studentAccountId = Number(studentAccountResult.insertId);
  const student = { id: fixture.studentAccountId, session_version: 0 };
  const [groupResult] = await pool.execute(
    "INSERT INTO work_groups(code,name_th,sort_order,is_active) VALUES(:code,:name,999,TRUE)",
    { code: `QCAL${marker}`.slice(0, 30), name: `QA Calendar ${marker}` },
  );
  fixture.groupId = Number(groupResult.insertId);
  const group = { id: fixture.groupId };
  const multiTitle = `QA ช่วงหลายวัน ${marker}`;
  const workTitle = `QA งานในปฏิทิน ${marker}`;
  for (const [index, title] of [multiTitle, ...Array.from({ length: 4 }, (_, i) => `QA กิจกรรม ${i + 1} ${marker}`)].entries()) {
    const [result] = await pool.execute(
      `INSERT INTO school_calendar_events
        (event_date,end_date,title,description,event_type,created_by_user_id)
       VALUES(:startDate,:endDate,:title,'รายละเอียดทดสอบปฏิทิน','activity',:adminId)`,
      {
        adminId: admin.id,
        endDate: index === 0 ? "2026-09-20" : null,
        startDate: index === 0 ? "2026-09-17" : "2026-09-18",
        title,
      },
    );
    createdEventIds.push(Number(result.insertId));
  }
  const [workResult] = await pool.execute(
    `INSERT INTO work_items
      (work_group_id,title,starts_on,ends_on,show_on_calendar,created_by_user_id,updated_by_user_id)
     VALUES(:groupId,:title,'2026-09-18','2026-09-19',1,:adminId,:adminId)`,
    { adminId: admin.id, groupId: group.id, title: workTitle },
  );
  workItemId = Number(workResult.insertId);

  browser = await chromium.launch();
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const context = await browser.newContext({ viewport });
    await context.addCookies([{ name: "ncss_session", url: baseUrl, value: sessionCookie(admin, "staff") }]);
    const page = await context.newPage();
    await page.goto(`${baseUrl}/calendar?month=2026-09`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close()));
    await page.getByRole("link", { name: "เดือนถัดไป" }).click();
    await page.waitForURL(/month=2026-10/);
    await page.getByRole("link", { name: "เดือนก่อน" }).click();
    await page.waitForURL(/month=2026-09/);
    const day = page.getByRole("group", { name: /18 กันยายน 2569 · 6 รายการ/ });
    await day.waitFor();
    await day.getByRole("button", { name: /ดูรายการทั้งหมด 6 รายการ/ }).click();
    const allDay = page.getByRole("dialog", { name: /18 กันยายน 2569/ });
    await allDay.getByText("กิจกรรมและงาน 6 รายการ").waitFor();
    await allDay.getByRole("button", { name: new RegExp(multiTitle) }).click();
    const detail = page.getByRole("dialog", { name: multiTitle });
    await detail.getByText(/17 กันยายน 2569.*20 กันยายน 2569.*4 วัน/).waitFor();
    if (await detail.getByText("ไม่ระบุเวลา").count()) throw new Error("QA_OPTIONAL_TIME_SHOWN_AS_MISSING");
    await detail.getByRole("button", { name: "ปิด" }).click();

    await day.getByRole("button", { name: new RegExp(workTitle) }).click();
    const workDetail = page.getByRole("dialog", { name: workTitle });
    await workDetail.getByRole("link", { name: "เปิดรายละเอียดงาน" }).waitFor();
    await workDetail.getByRole("button", { name: "ปิด" }).click();

    await page.getByRole("button", { name: "เพิ่มกิจกรรม" }).click();
    const editor = page.getByRole("dialog", { name: "เพิ่มกิจกรรม" });
    await editor.getByRole("radio", { name: "หลายวันต่อเนื่อง" }).check();
    await editor.getByRole("textbox", { name: "วันที่เริ่ม" }).fill("17/09/2569");
    await editor.getByRole("textbox", { name: "วันที่สิ้นสุด" }).fill("20/09/2569");
    await editor.getByText("กิจกรรมจะแสดงในปฏิทินทุกวันตั้งแต่วันเริ่มถึงวันสิ้นสุด รวม 4 วัน").waitFor();
    await editor.getByRole("button", { name: "ปิดแบบฟอร์มกิจกรรม" }).click();

    await page.getByRole("link", { name: "เดือนถัดไป" }).click();
    await page.waitForURL(/month=2026-10/);
    await page.getByRole("link", { name: "เดือนก่อน" }).click();
    await page.waitForURL(/month=2026-09/);
    if (await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)) {
      throw new Error("QA_CALENDAR_HORIZONTAL_OVERFLOW");
    }
    await context.close();
  }

  const studentContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await studentContext.addCookies([{ name: "ncss_session", url: baseUrl, value: sessionCookie(student, "student") }]);
  const studentPage = await studentContext.newPage();
  await studentPage.goto(`${baseUrl}/student/calendar?month=2026-09`, { waitUntil: "networkidle" });
  await studentPage.evaluate(() => document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close()));
  const studentDay = studentPage.getByRole("group", { name: /18 กันยายน 2569 · 5 รายการ/ });
  await studentDay.waitFor();
  await studentDay.getByRole("button", { name: /ดูรายการทั้งหมด 5 รายการ/ }).click();
  await studentPage.getByRole("dialog", { name: /18 กันยายน 2569/ }).getByRole("button", { name: new RegExp(multiTitle) }).click();
  await studentPage.getByRole("dialog", { name: multiTitle }).getByText(/4 วัน/).waitFor();
  await studentContext.close();
  console.log(JSON.stringify({ calendarWorkflow: "passed", fixtureDatabase: "isolated_test", viewports: [390, 1440] }));
} finally {
  if (browser) await browser.close();
  if (workItemId) await pool.execute("DELETE FROM work_items WHERE id=:id", { id: workItemId });
  for (const id of createdEventIds) {
    await pool.execute("DELETE FROM calendar_event_daily_dismissals WHERE calendar_event_id=:id", { id });
    await pool.execute("DELETE FROM school_calendar_events WHERE id=:id", { id });
  }
  if (fixture.studentAccountId) await pool.execute("DELETE FROM student_accounts WHERE id=:id", { id: fixture.studentAccountId });
  if (fixture.studentId) {
    await pool.execute("DELETE FROM student_enrollments WHERE student_id=:id", { id: fixture.studentId });
    await pool.execute("DELETE FROM students WHERE id=:id", { id: fixture.studentId });
  }
  if (fixture.classroomId) await pool.execute("DELETE FROM classrooms WHERE id=:id", { id: fixture.classroomId });
  if (fixture.groupId) await pool.execute("DELETE FROM work_groups WHERE id=:id", { id: fixture.groupId });
  if (fixture.adminId) await pool.execute("DELETE FROM users WHERE id=:id", { id: fixture.adminId });
  await pool.end();
  console.log(JSON.stringify({ calendarFixtureCleanup: "complete" }));
}
