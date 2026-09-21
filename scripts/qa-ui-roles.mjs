import AxeBuilder from "@axe-core/playwright";
import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import nextEnv from "@next/env";
import mysql from "mysql2/promise";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const baseUrl = process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3000";
const parsedBaseUrl = new URL(baseUrl);
if (!["127.0.0.1", "localhost"].includes(parsedBaseUrl.hostname)) {
  throw new Error("UI role QA can run against localhost only");
}
if (!process.env.AUTH_SECRET) {
  throw new Error("AUTH_SECRET is required for UI role QA");
}

const databaseUrl = new URL(process.env.DATABASE_URL);
const sslMode = databaseUrl.searchParams.get("ssl-mode");
databaseUrl.searchParams.delete("ssl-mode");
const inlineCert = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n").trim();
const certPath = process.env.DATABASE_CA_CERT_PATH?.trim();
const ca = certPath ? readFileSync(certPath, "utf8").trim() : inlineCert;
const pool = mysql.createPool({
  connectionLimit: 1,
  namedPlaceholders: true,
  ssl: sslMode?.toUpperCase() === "REQUIRED"
    ? { ca, minVersion: "TLSv1.2", rejectUnauthorized: true }
    : undefined,
  uri: databaseUrl.toString(),
});

async function first(sql, params = {}) {
  const [rows] = await pool.execute(sql, params);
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
const executive = await first(
  `SELECT u.id,u.session_version,'staff' accountType
   FROM users u LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
   WHERE u.role='executive' AND ${activeStaffWhere} ORDER BY u.id LIMIT 1`,
);
const teacher = await first(
  `SELECT u.id,u.session_version,'staff' accountType,ca.classroom_id
   FROM users u
   INNER JOIN classroom_advisors ca ON ca.teacher_user_id=u.id
   INNER JOIN classrooms c ON c.id=ca.classroom_id
   INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
   LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
   WHERE u.role='teacher' AND ${activeStaffWhere}
   ORDER BY u.id LIMIT 1`,
);
const fallbackTeacher = teacher ?? await first(
  `SELECT u.id,u.session_version,'staff' accountType,NULL classroom_id
   FROM users u LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
   WHERE u.role='teacher' AND ${activeStaffWhere} ORDER BY u.id LIMIT 1`,
);
const trainee = await first(
  `SELECT u.id,u.session_version,'staff' accountType,ca.classroom_id
   FROM users u
   INNER JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
   LEFT JOIN classroom_advisors ca ON ca.teacher_user_id=u.id
   WHERE u.role='trainee' AND ${activeStaffWhere}
     AND (:qaTraineeId IS NULL OR u.id=:qaTraineeId)
     AND t.training_starts_on IS NOT NULL
     AND t.training_ends_on IS NOT NULL
     AND t.training_starts_on<=CURRENT_DATE()
     AND t.training_ends_on>=CURRENT_DATE()
   ORDER BY u.id LIMIT 1`,
  { qaTraineeId: Number(process.env.QA_TRAINEE_ID) || null },
);
const student = await first(
  `SELECT sa.id,sa.session_version,'student' accountType,sa.student_id,se.classroom_id,s.class_level
   FROM student_accounts sa
   INNER JOIN students s ON s.id=sa.student_id AND s.deleted_at IS NULL
   INNER JOIN student_enrollments se ON se.student_id=s.id AND se.status='กำลังศึกษา'
   INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
   WHERE sa.locked_at IS NULL
   ORDER BY sa.id LIMIT 1`,
);
const sampleStudent = await first(
  `SELECT s.id,se.classroom_id,s.class_level
   FROM students s
   INNER JOIN student_enrollments se ON se.student_id=s.id AND se.status='กำลังศึกษา'
   INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
   WHERE s.deleted_at IS NULL ORDER BY se.classroom_id,se.student_number,s.id LIMIT 1`,
);
const teacherStudent = fallbackTeacher?.classroom_id
  ? await first(
      `SELECT s.id,se.classroom_id,s.class_level
       FROM student_enrollments se INNER JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
       WHERE se.classroom_id=:classroomId AND se.status='กำลังศึกษา'
       ORDER BY se.student_number,s.id LIMIT 1`,
      { classroomId: fallbackTeacher.classroom_id },
    )
  : null;
const traineeStudent = trainee?.classroom_id
  ? await first(
      `SELECT s.id,se.classroom_id,s.class_level
       FROM student_enrollments se INNER JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
       WHERE se.classroom_id=:classroomId AND se.status='กำลังศึกษา'
       ORDER BY se.student_number,s.id LIMIT 1`,
      { classroomId: trainee.classroom_id },
    )
  : null;
const event = await first("SELECT id FROM school_calendar_events ORDER BY event_date DESC,id DESC LIMIT 1");
const workItem = await first("SELECT id FROM work_items ORDER BY id DESC LIMIT 1");
const incomingDocument = await first("SELECT id FROM incoming_documents ORDER BY id DESC LIMIT 1");
const careRecord = await first(
  `SELECT record_type,id FROM (
     SELECT 'health' record_type,id FROM student_health_records
     UNION ALL SELECT 'home-visit',id FROM home_visit_records
     UNION ALL SELECT 'case',id FROM student_support_cases
   ) records ORDER BY id LIMIT 1`,
);

if (!admin || !executive || !fallbackTeacher || !student || !sampleStudent) {
  throw new Error("UI role QA requires representative admin, executive, teacher, student, and active enrollment records");
}

const classroomId = Number(sampleStudent.classroom_id);
const studentId = Number(sampleStudent.id);
const teacherStudentId = Number(teacherStudent?.id ?? sampleStudent.id);
const teacherClassroomId = Number(teacherStudent?.classroom_id ?? sampleStudent.classroom_id);
const traineeStudentId = Number(traineeStudent?.id ?? sampleStudent.id);
const traineeClassroomId = Number(traineeStudent?.classroom_id ?? sampleStudent.classroom_id);
const level = encodeURIComponent(String(sampleStudent.class_level));

const sharedStaffRoutes = [
  "/account/password",
  "/account/profile",
  "/calendar",
  "/help",
  "/information",
  `/information/classrooms/${classroomId}`,
  `/information/levels/${level}`,
  `/information/students/${studentId}`,
  "/people",
  "/work",
  "/work/archive",
  `/people/staff/${fallbackTeacher.id}`,
  `/people/students/${studentId}`,
  "/reports/attendance",
  "/reports/attendance/absent",
  "/reports/staff",
  `/reports/staff/people/${fallbackTeacher.id}`,
];

function teacherLikeRole(account, name, assignedStudentId, assignedClassroomId) {
  return {
    account,
    deniedRoutes: ["/admin/import-export", "/executive", "/student", "/work/new"],
    home: "/teacher",
    name,
    releaseRoutes: ["/teacher", "/homeroom", "/student-care", "/work", "/work/archive", "/incoming-documents"],
    routes: [
      ...sharedStaffRoutes.filter((route) => !route.startsWith("/reports/staff/people/")),
      `/reports/staff/people/${account.id}`,
      "/homeroom",
      "/incoming-documents",
      `/reports/attendance/students/${assignedStudentId}?classroomId=${assignedClassroomId}`,
      "/sdq/teacher",
      `/sdq/teacher/assess/${assignedStudentId}`,
      "/sdq/teacher/status",
      `/sdq/teacher/students/${assignedStudentId}`,
      "/student-care",
      `/student-care/students/${assignedStudentId}`,
      "/student-access",
      "/teacher",
    ],
  };
}

const roleRoutes = [
  {
    account: admin,
    deniedRoutes: ["/student"],
    home: "/teacher",
    name: "admin",
    releaseRoutes: ["/admin", "/admin/import-export", "/admin/people", "/calendar", "/incoming-documents", "/incoming-documents/new", "/work", "/work/archive", "/work/new"],
    routes: [
      ...sharedStaffRoutes,
      "/admin",
      "/admin/academic-year",
      "/admin/audit",
      "/admin/data-health",
      "/admin/import-export",
      "/admin/lifecycle",
      "/admin/lifecycle/history",
      "/admin/master-data",
      "/admin/passwords",
      "/admin/people",
      "/admin/sdq",
      "/admin/sdq/rounds",
      "/admin/settings",
      "/admin/student-care",
      ...(careRecord ? [`/admin/student-care/${careRecord.record_type}/${careRecord.id}`] : []),
      ...(event ? [`/calendar/events/${event.id}/edit`] : []),
      "/executive",
      "/homeroom",
      "/incoming-documents",
      "/incoming-documents/new",
      ...(incomingDocument ? [`/incoming-documents/${incomingDocument.id}`] : []),
      `/reports/attendance/students/${studentId}?classroomId=${classroomId}`,
      "/reports/sdq",
      `/reports/sdq/classrooms/${classroomId}`,
      `/reports/sdq/students/${studentId}`,
      "/sdq/teacher",
      `/sdq/teacher/assess/${studentId}`,
      "/sdq/teacher/status",
      `/sdq/teacher/students/${studentId}`,
      "/student-care",
      `/student-care/students/${studentId}`,
      "/student-access",
      "/teacher",
      "/work/new",
      ...(workItem ? [`/work/${workItem.id}`] : []),
    ],
  },
  {
    account: executive,
    deniedRoutes: ["/admin/import-export", "/homeroom", "/student"],
    home: "/executive",
    name: "executive",
    releaseRoutes: ["/calendar", "/executive", "/incoming-documents", "/reports/attendance", "/reports/sdq", "/work", "/work/archive", "/work/new"],
    routes: [
      "/account/password",
      "/account/profile",
      "/calendar",
      ...(event ? [`/calendar/events/${event.id}/edit`] : []),
      "/executive",
      "/help",
      "/information",
      "/incoming-documents",
      "/incoming-documents/new",
      ...(incomingDocument ? [`/incoming-documents/${incomingDocument.id}`] : []),
      `/information/classrooms/${classroomId}`,
      `/information/levels/${level}`,
      `/information/students/${studentId}`,
      "/people",
      `/people/staff/${fallbackTeacher.id}`,
      `/people/students/${studentId}`,
      "/reports/attendance",
      "/reports/attendance/absent",
      `/reports/attendance/students/${studentId}?classroomId=${classroomId}`,
      "/reports/sdq",
      `/reports/sdq/classrooms/${classroomId}`,
      `/reports/sdq/students/${studentId}`,
      "/reports/staff",
      `/reports/staff/people/${fallbackTeacher.id}`,
      "/work",
      "/work/archive",
      "/work/new",
      ...(workItem ? [`/work/${workItem.id}`] : []),
    ],
  },
  teacherLikeRole(fallbackTeacher, "teacher", teacherStudentId, teacherClassroomId),
  ...(trainee ? [teacherLikeRole(trainee, "trainee", traineeStudentId, traineeClassroomId)] : []),
  {
    account: student,
    deniedRoutes: ["/admin/import-export", "/people", "/reports/attendance"],
    home: "/student",
    name: "student",
    releaseRoutes: ["/student", "/student/profile", "/student/attendance", "/student/sdq", "/student/calendar"],
    routes: [
      "/student",
      "/student/attendance",
      "/student/card",
      "/student/calendar",
      "/student/profile",
      "/student/sdq",
      "/student/sdq/parent",
      "/student/sdq/results",
      "/student/sdq/self",
    ],
  },
];

const viewports = [
  { height: 844, name: "mobile", width: 390 },
  { height: 1024, name: "tablet", width: 768 },
  { height: 900, name: "desktop-compact", width: 1280 },
  { height: 1000, name: "desktop", width: 1440 },
];
const onlyRole = process.env.QA_ROLE?.trim();
if (onlyRole && !roleRoutes.some((item) => item.name === onlyRole)) {
  await pool.end();
  throw new Error(`No eligible QA account for role: ${onlyRole}. No role checks were run.`);
}
const onlyRoute = process.env.QA_ROUTE?.trim();
const onlyViewport = process.env.QA_VIEWPORT?.trim();
const authorizationOnly = process.env.QA_AUTHORIZATION_ONLY === "1";
const releaseMatrix = process.env.QA_RELEASE_MATRIX === "1";
const captureSuccessful = process.env.QA_CAPTURE === "1";
const exerciseHomeroomDraft = process.env.QA_HOMEROOM_DRAFT === "1";
const exerciseStaffWorkflow = process.env.QA_STAFF_WORKFLOW === "1";
const exerciseProfileWorkflow = process.env.QA_PROFILE_WORKFLOW === "1";
const simulateHomeroomFailure = process.env.QA_HOMEROOM_FAILURE === "1";
const exerciseImportPreview = process.env.QA_IMPORT_PREVIEW === "1";
const exercisePeopleReturn = process.env.QA_PEOPLE_RETURN === "1";
const exerciseStudentProfile = process.env.QA_STUDENT_PROFILE === "1";
const exerciseStudentProfileSave = process.env.QA_STUDENT_PROFILE_SAVE === "1";
const assertUniformTableRows = process.env.QA_TABLE_ROW_COLORS === "1";
const assertPageScrollOwnership = process.env.QA_PAGE_SCROLL_OWNERSHIP === "1";
const exerciseAnnouncementPopup = process.env.QA_ANNOUNCEMENT_POPUP === "1";
const exerciseAnnouncementManagement = process.env.QA_ANNOUNCEMENT_MANAGEMENT === "1";
if ((exerciseAnnouncementPopup || exerciseAnnouncementManagement) &&
    (databaseUrl.pathname !== "/ncss2026_dev" || !["127.0.0.1", "localhost"].includes(databaseUrl.hostname))) {
  await pool.end();
  throw new Error("Announcement fixture QA requires the local ncss2026_dev tunnel");
}
let qaAnnouncementId = null;
let qaFollowupAnnouncementId = null;
let qaCalendarEventId = null;
const qaAnnouncementTitle = `ประกาศทดสอบ ${Date.now()}`;
const qaFollowupAnnouncementTitle = `ประกาศใหม่ระหว่างวัน ${Date.now()}`;
const qaAnnouncementBody = "ประกาศทดสอบสำหรับตรวจการอ่านเนื้อหายาวบนมือถือ ".repeat(12);
const qaCalendarEventTitle = `กิจกรรมวันนี้ทดสอบ ${Date.now()}`;
const qaManagedAnnouncementTitle = `ประกาศจัดการทดสอบ ${Date.now()}`;
if (exerciseAnnouncementPopup) {
  const [result] = await pool.execute(
    `INSERT INTO announcements
      (title,body,kind,audience,status,starts_at,ends_at,created_by_user_id,updated_by_user_id)
      VALUES(:title,:body,'update','all','published',
             NOW(),DATE_ADD(NOW(),INTERVAL 1 DAY),:adminId,:adminId)`,
    { adminId: admin.id, body: qaAnnouncementBody, title: qaAnnouncementTitle },
  );
  qaAnnouncementId = Number(result.insertId);
  const [calendarResult] = await pool.execute(
    `INSERT INTO school_calendar_events
      (event_date,start_time,end_time,title,description,location,event_type,created_by_user_id)
      VALUES(DATE(UTC_TIMESTAMP() + INTERVAL 7 HOUR),'07:30:00','08:15:00',:title,'ใช้ตรวจสอบกิจกรรมวันนี้ใน Popup',
            'ห้องประชุม','meeting',:adminId)`,
    { adminId: admin.id, title: qaCalendarEventTitle },
  );
  qaCalendarEventId = Number(calendarResult.insertId);
}
const browser = await chromium.launch();
const startedAt = new Date();
const runId = startedAt.toISOString().replace(/[:.]/g, "-");
const screenshotDir = join(tmpdir(), "ncss2026-ui-role-qa", runId);
mkdirSync(screenshotDir, { recursive: true });
const failures = [];
const results = [];
let checks = 0;

console.log(`QA evidence directory: ${screenshotDir}`);

for (const role of roleRoutes.filter((item) => !onlyRole || item.name === onlyRole)) {
  for (const viewport of viewports.filter((item) => !onlyViewport || item.name === onlyViewport)) {
    const context = await browser.newContext({ viewport });
    await context.addCookies([{
      name: "ncss_session",
      url: baseUrl,
      value: sessionCookie(role.account),
    }]);

    const routes = authorizationOnly
      ? []
      : onlyRoute
        ? [onlyRoute]
        : releaseMatrix && viewport.name !== "desktop-compact"
          ? role.releaseRoutes
          : [...new Set(role.routes)];
    for (const route of routes) {
      const page = await context.newPage();
      const browserProblems = [];
      page.on("console", (message) => {
        if (["error", "warning"].includes(message.type())) {
          const source = message.location().url;
          browserProblems.push(`${message.type()}: ${message.text()}${source ? ` (${source})` : ""}`);
        }
      });
      page.on("pageerror", (error) => browserProblems.push(`pageerror: ${error.message}`));
      page.on("requestfailed", (request) => {
        const failure = request.failure()?.errorText;
        if (failure && !failure.includes("net::ERR_ABORTED")) {
          browserProblems.push(`requestfailed: ${failure} (${request.url()})`);
        }
      });

      try {
        const response = await page.goto(new URL(route, baseUrl).toString(), { timeout: 60_000, waitUntil: "domcontentloaded" });
        await page.waitForTimeout(150);
        const finalPath = new URL(page.url()).pathname;
        if (!response || response.status() >= 400 || finalPath === "/login" || finalPath === "/inactive") {
          throw new Error(`unexpected response ${response?.status() ?? "none"} at ${finalPath}`);
        }

        if (assertUniformTableRows) {
          const mismatches = await page.locator("table tbody tr").evaluateAll((rows) => {
            function visibleBackground(element) {
              let current = element;
              while (current && current !== document.documentElement) {
                const color = getComputedStyle(current).backgroundColor;
                if (color !== "transparent" && color !== "rgba(0, 0, 0, 0)") return color;
                current = current.parentElement;
              }
              return "transparent";
            }

            return rows.flatMap((row, rowIndex) => {
              const cells = [...row.children].filter((cell) => cell.tagName === "TD" && cell.colSpan === 1);
              if (cells.length < 2) return [];
              const colors = cells.map((cell) => visibleBackground(cell));
              return new Set(colors).size > 1 ? [{ colors, row: rowIndex + 1 }] : [];
            });
          });
          if (mismatches.length) {
            throw new Error(`table row cells use different visible backgrounds: ${JSON.stringify(mismatches.slice(0, 5))}`);
          }
        }

        if (exerciseAnnouncementPopup) {
          const announcementDialog = page.getByRole("dialog", { name: "ข่าวสารและประกาศ" });
          await announcementDialog.getByText(qaAnnouncementTitle).waitFor();
          await announcementDialog.getByText(qaCalendarEventTitle).waitFor();
          const announcementArticle = announcementDialog.getByRole("article").filter({ hasText: qaAnnouncementTitle });
          const announcementBeforeCalendar = await announcementArticle.evaluate((article, calendarTitle) => {
            const calendar = [...article.closest("dialog").querySelectorAll("article")]
              .find((item) => item.textContent.includes(calendarTitle));
            return Boolean(calendar && article.compareDocumentPosition(calendar) & Node.DOCUMENT_POSITION_FOLLOWING);
          }, qaCalendarEventTitle);
          if (!announcementBeforeCalendar) throw new Error("daily popup did not prioritize announcements");
          const longBody = announcementArticle.locator("details");
          await longBody.getByText("อ่านรายละเอียดทั้งหมด").click();
          if (await longBody.getAttribute("open") === null) throw new Error("long announcement did not expand");
          await longBody.getByText("ย่อรายละเอียด").click();
          if (await longBody.getAttribute("open") !== null) throw new Error("long announcement did not collapse");
          if (captureSuccessful) {
            const popupScreenshot = join(screenshotDir, `${role.name}-${viewport.name}-announcement-popup.png`);
            await page.screenshot({ fullPage: true, path: popupScreenshot });
            console.log(`captured ${popupScreenshot}`);
          }
          await announcementDialog.getByRole("button", { name: "ปิดสำหรับวันนี้" }).click();
          await announcementDialog.waitFor({ state: "hidden" });
          await page.reload({ waitUntil: "domcontentloaded" });
          if (await page.getByRole("dialog", { name: "ข่าวสารและประกาศ" }).isVisible()) {
            throw new Error("dismissed announcement appeared again on the same day");
          }
          const [followupResult] = await pool.execute(
            `INSERT INTO announcements
              (title,body,kind,audience,status,starts_at,ends_at,created_by_user_id,updated_by_user_id)
             VALUES(:title,'ใช้ตรวจสอบว่าประกาศใหม่ในวันเดิมยังแสดง','urgent','all','published',
                    NOW(),DATE_ADD(NOW(),INTERVAL 1 DAY),:adminId,:adminId)`,
            { adminId: admin.id, title: qaFollowupAnnouncementTitle },
          );
          qaFollowupAnnouncementId = Number(followupResult.insertId);
          await page.reload({ waitUntil: "domcontentloaded" });
          await page.getByRole("dialog", { name: "ข่าวสารและประกาศ" }).getByText(qaFollowupAnnouncementTitle).waitFor();
          await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close()));
        }

        if (exerciseAnnouncementManagement && role.name === "admin" && finalPath === "/calendar") {
          await page.getByRole("button", { name: "เพิ่มประกาศ" }).click();
          const announcementForm = page.getByRole("dialog", { name: "เพิ่มประกาศ" });
          await announcementForm.getByLabel("หัวข้อประกาศ").fill(qaManagedAnnouncementTitle);
          await announcementForm.getByLabel("รายละเอียด").fill("ประกาศนี้สร้างจากชุดทดสอบการจัดการประกาศ");
          await announcementForm.getByLabel("ประเภท").selectOption("update");
          await announcementForm.getByLabel("กลุ่มผู้รับ").selectOption("staff");
          await announcementForm.getByLabel("สถานะ").selectOption("draft");
          await announcementForm.getByRole("button", { name: "บันทึกประกาศ" }).click();
          await page.waitForURL(/\/calendar(?:#announcements)?$/);
          await page.goto(`${baseUrl}/calendar?announcementQ=${encodeURIComponent(qaManagedAnnouncementTitle)}#announcements`, { waitUntil: "networkidle" });
          await page.getByRole("heading", { exact: true, name: qaManagedAnnouncementTitle }).waitFor();

          await page.getByRole("button", { name: `แก้ไขประกาศ ${qaManagedAnnouncementTitle}` }).click();
          const editDialog = page.getByRole("dialog", { name: "แก้ไขประกาศ" });
          await editDialog.getByLabel("หัวข้อประกาศ").fill(`${qaManagedAnnouncementTitle} แก้ไขแล้ว`);
          await editDialog.getByRole("button", { name: "บันทึกการแก้ไข" }).click();
          await page.waitForURL(/\/calendar(?:#announcements)?$/);
          await page.goto(`${baseUrl}/calendar?announcementQ=${encodeURIComponent(`${qaManagedAnnouncementTitle} แก้ไขแล้ว`)}#announcements`, { waitUntil: "networkidle" });
          await page.getByRole("heading", { exact: true, name: `${qaManagedAnnouncementTitle} แก้ไขแล้ว` }).waitFor();

          page.once("dialog", (dialog) => dialog.accept());
          await page.getByRole("button", { name: `เก็บประกาศ ${qaManagedAnnouncementTitle} แก้ไขแล้ว` }).click();
          const managedAnnouncement = page.getByRole("article").filter({ hasText: `${qaManagedAnnouncementTitle} แก้ไขแล้ว` });
          await managedAnnouncement.getByText("เก็บถาวร", { exact: true }).waitFor();

          page.once("dialog", (dialog) => dialog.accept());
          await managedAnnouncement.getByRole("button", { name: `ลบประกาศ ${qaManagedAnnouncementTitle} แก้ไขแล้ว` }).click();
          await page.waitForURL(/\/calendar(?:#announcements)?$/);
          await page.waitForLoadState("networkidle");
          if (await page.getByRole("heading", { exact: true, name: `${qaManagedAnnouncementTitle} แก้ไขแล้ว` }).count()) {
            throw new Error("managed announcement was not deleted");
          }
        }

        if (exerciseHomeroomDraft && finalPath === "/homeroom") {
          const searchInput = page.getByLabel("ค้นหานักเรียนจากชื่อ รหัส หรือเลขที่");
          await searchInput.fill("07030");
          await page.getByText("แสดง 1 จาก").waitFor();
          await searchInput.fill("");

          if (viewport.width < 768) {
            const statusButtons = page.getByRole("button", { name: /ตั้งสถานะของ.+เป็น/ });
            const buttonHeights = await statusButtons.evaluateAll((buttons) => (
              buttons.slice(0, 6).map((button) => button.getBoundingClientRect().height)
            ));
            if (buttonHeights.some((height) => height < 44)) {
              throw new Error(`homeroom touch target is below 44px: ${buttonHeights.join(",")}`);
            }
            await page.getByRole("button", { name: /ตั้งสถานะของ.+เป็นขออนุญาตเข้าสาย/ }).first().click();
          } else {
            const statusSelect = page.getByLabel(/สถานะของ/).first();
            await statusSelect.focus();
            await statusSelect.selectOption("ขออนุญาตเข้าสาย");
          }
          const authorizedLateNote = page.getByLabel(/เหตุผลที่.+ขออนุญาตเข้าสาย/).filter({ visible: true }).first();
          await authorizedLateNote.waitFor();
          const submitButton = page.getByRole("button", { name: /บันทึกการ(แก้ไข)?เช็คชื่อวันนี้/ });
          if (await submitButton.isEnabled()) {
            throw new Error("homeroom allowed authorized late without its required note");
          }
          await authorizedLateNote.fill("ผู้ปกครองพาไปทำฟัน เข้ามาเรียนคาบ 3");
          if (!(await submitButton.isEnabled())) {
            throw new Error("homeroom stayed blocked after the authorized-late note was filled");
          }
          await page.getByText("เปลี่ยนจากข้อมูลเดิม 1 คน").waitFor();

          let confirmation = "";
          if (simulateHomeroomFailure) {
            await page.route("**/*", async (route) => {
              if (route.request().method() === "POST") {
                await route.abort("failed");
              } else {
                await route.continue();
              }
            });
          }
          page.once("dialog", async (dialog) => {
            confirmation = dialog.message();
            if (simulateHomeroomFailure) await dialog.accept();
            else await dialog.dismiss();
          });
          if (viewport.width < 768) {
            await submitButton.click();
          } else {
            await submitButton.focus();
            await submitButton.press("Enter");
          }
          if (!confirmation.includes("ขออนุญาตเข้าสาย 1")) {
            throw new Error(`homeroom confirmation did not summarize the draft: ${confirmation}`);
          }
          if (simulateHomeroomFailure) {
            await page.getByText("ส่งข้อมูลไม่สำเร็จ ค่าที่เลือกยังอยู่ในหน้านี้").waitFor();
            await page.getByText("เปลี่ยนจากข้อมูลเดิม 1 คน").waitFor();
            if (await authorizedLateNote.inputValue() !== "ผู้ปกครองพาไปทำฟัน เข้ามาเรียนคาบ 3") {
              throw new Error("homeroom discarded the authorized-late note after a failed request");
            }
          }
        }

        if (exerciseImportPreview && finalPath === "/admin/import-export") {
          const csvInput = page.locator('textarea[name="csv"]').first();
          const previewForm = csvInput.locator("xpath=ancestor::form");
          const invalidCsv = 'unknown_column\n"test-value"';
          await csvInput.fill(invalidCsv);
          await previewForm.locator('input[name="reason"]').fill("ทดสอบ preview ข้อมูลผิดรูปแบบ");
          await previewForm.getByRole("button", { name: "ตรวจสอบข้อมูลก่อนนำเข้า" }).click();
          await page.getByRole("alert").filter({ hasText: "ยังนำเข้าไม่ได้" }).waitFor();
          if (!(await csvInput.inputValue()).includes(invalidCsv)) {
            throw new Error("import preview discarded the entered CSV after validation failed");
          }
          const currentStep = page.locator('[aria-current="step"]').filter({ hasText: "ตรวจสอบ" });
          if (await currentStep.count() < 1) throw new Error("import workflow did not identify the validation step");
        }

        if (role.name === "executive" && finalPath === "/calendar") {
          await page.getByRole("button", { name: "เพิ่มประกาศ" }).waitFor();
          await page.getByRole("button", { name: "เพิ่มกิจกรรม" }).waitFor();
          await page.getByRole("heading", { name: "จัดการวันหยุดและวันเรียนชดเชย" }).waitFor();
          await page.getByRole("button", { name: "บันทึกปฏิทิน" }).waitFor();
        }

        if (exercisePeopleReturn && finalPath === "/admin/people") {
          const sourceUrl = new URL(page.url());
          await page.getByRole("link", { name: "เปิดข้อมูล" }).first().click();
          await page.getByRole("link", { name: "กลับผลการค้นหา" }).click();
          await page.waitForURL((url) => url.pathname === sourceUrl.pathname);
          await page.getByRole("heading", { level: 1 }).waitFor();
          const returnedUrl = new URL(page.url());
          if (returnedUrl.pathname !== sourceUrl.pathname || returnedUrl.search !== sourceUrl.search) {
            throw new Error(`people search context was lost: ${sourceUrl.pathname}${sourceUrl.search} -> ${returnedUrl.pathname}${returnedUrl.search}`);
          }
        }

        if ((exerciseStudentProfile || exerciseStudentProfileSave) && finalPath === "/student/profile") {
          const editButton = page.locator("#student-self-profile-form").getByRole("button", { name: "แก้ไขข้อมูล" });
          if (viewport.width >= 768) {
            await editButton.focus();
            await editButton.press("Enter");
          } else {
            await editButton.click();
          }
          const saveButton = page.getByRole("button", { name: "บันทึกข้อมูลของฉัน" });
          if (exerciseStudentProfileSave) {
            const assertParentPrefixesAreNotRepeated = async () => {
              for (const fieldName of ["fatherName", "motherName", "guardianName"]) {
                const value = await page.locator(`input[name="${fieldName}"]`).inputValue();
                if (/^(เด็กหญิง|เด็กชาย|นางสาว|ด\.ญ\.|ด\.ช\.|น\.ส\.|นาง|นาย)\s+\1(?:\s|$)/u.test(value.trim())) {
                  throw new Error(`student profile repeated a parent prefix in ${fieldName}`);
                }
              }
            };
            await assertParentPrefixesAreNotRepeated();
            await saveButton.click();
            await page.getByRole("status").filter({ hasText: "บันทึกสำเร็จ" }).waitFor({ timeout: 10_000 });
            await page.getByRole("button", { name: "บันทึกข้อมูลของฉัน" }).waitFor({ timeout: 2_000 });
            await page.reload();
            await page.locator("#student-self-profile-form").getByRole("button", { name: "แก้ไขข้อมูล" }).click();
            await assertParentPrefixesAreNotRepeated();
          } else {
            const citizenInput = page.locator('input[name="citizenId"]');
            await citizenInput.fill("123");
            const healthSection = page.getByRole("button", { name: "สุขภาพและติดต่อ" });
            if (viewport.width >= 768) {
              await healthSection.focus();
              await healthSection.press("Enter");
              await saveButton.focus();
              await saveButton.press("Enter");
            } else {
              await healthSection.click();
              await saveButton.click();
            }
            const alert = page.getByRole("alert").filter({ hasText: "เลขประจำตัวประชาชนต้องเป็นตัวเลข 13 หลัก" });
            await alert.waitFor();
            const returnButton = alert.getByRole("button", { name: "เปิดหมวดข้อมูลส่วนตัว" });
            if (viewport.width >= 768) {
              await returnButton.focus();
              await returnButton.press("Enter");
            } else {
              await returnButton.click();
            }
            await citizenInput.waitFor({ state: "visible" });
            if (await citizenInput.inputValue() !== "123") {
              throw new Error("student profile discarded the entered value after validation failed");
            }
            const identityStep = page.locator('[aria-current="step"]').filter({ hasText: "ข้อมูลส่วนตัว" });
            if (await identityStep.count() !== 1) throw new Error("student profile error did not return to the affected section");
          }
        }

        if (assertPageScrollOwnership && finalPath === "/admin" && viewport.width <= 1024) {
          const nestedVerticalScrollers = await page
            .getByRole("region", { name: "ภาพรวมการดำเนินงานวันนี้" })
            .evaluate((region) => [...region.querySelectorAll("*")].flatMap((element) => {
              const style = getComputedStyle(element);
              const scrollsVertically = ["auto", "scroll"].includes(style.overflowY)
                && element.scrollHeight > element.clientHeight + 1;
              return scrollsVertically ? [{
                className: typeof element.className === "string" ? element.className : "",
                clientHeight: element.clientHeight,
                scrollHeight: element.scrollHeight,
              }] : [];
            }));
          if (nestedVerticalScrollers.length) {
            throw new Error(`daily operations traps vertical page scrolling: ${JSON.stringify(nestedVerticalScrollers)}`);
          }
        }

        if (exerciseStaffWorkflow && finalPath === "/teacher") {
          await page.getByText("เวลาเข้าวันนี้", { exact: true }).waitFor();
          await page.getByRole("button", { name: "บันทึกเวลาเข้าทำงานวันนี้", exact: true }).waitFor();
          await page.getByText(
            /ลงเวลากลับได้ตั้งแต่ 16:00 น\.|กรุณาลงเวลาเข้าก่อน|บันทึกเวลากลับเรียบร้อยแล้ว|วันนี้เป็นวันหยุด จึงไม่ต้องลงเวลา/,
          ).first().waitFor();
        }

        if (exerciseProfileWorkflow) {
          const profilePanelId = finalPath === "/student/profile"
            ? "student-self-profile-form"
            : finalPath === "/account/profile"
              ? "profile-form"
              : finalPath.startsWith("/people/students/") && role.name === "admin"
                ? "student-profile-form"
                : finalPath.startsWith("/people/staff/") && role.name === "admin"
                  ? "staff-profile-form"
                  : null;

          if (profilePanelId) {
            const panel = page.locator(`#${profilePanelId}`);
            await panel.getByRole("button", { name: "แก้ไขข้อมูล" }).click();
            await panel.getByText("ยังไม่มีการเปลี่ยนแปลง").waitFor();
            const editableInput = panel.locator("input:not([type=hidden])").first();
            const currentValue = await editableInput.inputValue();
            await editableInput.fill(`${currentValue} `);
            await panel.getByText("มีข้อมูลที่ยังไม่ได้บันทึก").waitFor();
            page.once("dialog", (dialog) => dialog.accept());
            await panel.getByRole("button", { name: "ปิดโหมดแก้ไข" }).click();
            await panel.getByRole("button", { name: "แก้ไขข้อมูล" }).waitFor();
          }

          const imageButton = page.getByRole("button", { name: "เปลี่ยนรูป" });
          if (await imageButton.count()) {
            await imageButton.click();
            const imageEditor = page.getByRole("region", { name: "จัดรูปโปรไฟล์" });
            await imageEditor.waitFor();
            await page.getByText("JPG, PNG หรือ WebP ไม่เกิน 5 MB").waitFor();
            await imageEditor.locator('input[type="file"]').setInputFiles({
              buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"),
              mimeType: "image/png",
              name: "qa-profile.png",
            });
            await imageEditor.getByText("qa-profile.png").waitFor();
            await imageEditor.getByRole("button", { name: "หมุนรูป" }).click();
            await imageEditor.getByRole("button", { name: "เริ่มใหม่" }).click();
            await imageEditor.getByRole("button", { name: "บันทึกรูป" }).waitFor();
            await page.getByRole("button", { name: "ปิดการแก้ไขรูป" }).click();
            await imageButton.waitFor();
          }
        }
        if (exerciseStaffWorkflow && finalPath === "/reports/staff") {
          const currentUrl = new URL(page.url());
          const manageMode = currentUrl.searchParams.get("view") !== "monthly"
            && currentUrl.searchParams.get("mode") === "manage";
          if (manageMode) {
            await page.getByRole("region", { name: "สถานะโหมดจัดการข้อมูล" }).waitFor();
            const summaryText = viewport.width >= 1024 ? "เปิดเครื่องมือแก้ไข" : "แก้ไขเวลาหรือสถานะ";
            const editor = page.locator("details:visible").filter({ hasText: summaryText }).first();
            await editor.waitFor();
            if (await editor.evaluate((element) => element.open)) throw new Error("staff editor opened before an explicit action");
            await editor.locator("summary").click();
            if (!(await editor.evaluate((element) => element.open))) throw new Error("staff editor did not open");
            await editor.getByLabel("เหตุผลที่แก้ไขเวลาปฏิบัติงาน").waitFor();
            await editor.locator("summary").click();
            if (await editor.evaluate((element) => element.open)) throw new Error("staff editor did not close");
          } else if (await page.getByRole("region", { name: "สถานะโหมดจัดการข้อมูล" }).count()) {
            throw new Error("staff management banner leaked into read-only mode");
          }
        }

        const structure = await page.evaluate(() => ({
          h1: document.querySelectorAll("h1").length,
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        }));
        if (structure.h1 !== 1) throw new Error(`expected one H1, found ${structure.h1}`);
        if (structure.overflow) {
          const overflowDetails = await page.evaluate(() => {
            const viewportWidth = document.documentElement.clientWidth;
            const elements = [...document.querySelectorAll("body *")]
              .map((element) => {
                const rect = element.getBoundingClientRect();
                return {
                  className: typeof element.className === "string" ? element.className.slice(0, 160) : "",
                  left: Math.round(rect.left),
                  right: Math.round(rect.right),
                  tag: element.tagName.toLowerCase(),
                  width: Math.round(rect.width),
                };
              })
              .filter((item) => item.right > viewportWidth + 1 || item.left < -1)
              .slice(0, 8);
            const internalOverflow = [...document.querySelectorAll("body *")]
              .map((element) => {
                const style = window.getComputedStyle(element);
                return {
                  className: typeof element.className === "string" ? element.className.slice(0, 160) : "",
                  clientWidth: element.clientWidth,
                  overflowX: style.overflowX,
                  scrollWidth: element.scrollWidth,
                  tag: element.tagName.toLowerCase(),
                };
              })
              .filter((item) => item.scrollWidth > item.clientWidth + 1 && !["auto", "scroll"].includes(item.overflowX))
              .slice(0, 8);
            return {
              clientWidth: viewportWidth,
              elements,
              internalOverflow,
              scrollWidth: document.documentElement.scrollWidth,
            };
          });
          throw new Error(`document has horizontal overflow: ${JSON.stringify(overflowDetails)}`);
        }

        const axe = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        const severe = axe.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
        if (severe.length) {
          throw new Error(`axe: ${severe.map((item) => `${item.id}(${item.nodes.length})`).join(", ")}`);
        }
        const unexpectedBrowserProblems = simulateHomeroomFailure && finalPath === "/homeroom"
          ? browserProblems.filter((problem) => !problem.includes("net::ERR_FAILED"))
          : browserProblems;
        if (unexpectedBrowserProblems.length) throw new Error(unexpectedBrowserProblems.join(" | "));
        let screenshot = null;
        if (captureSuccessful) {
          const slug = route.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") || "home";
          screenshot = join(screenshotDir, `${role.name}-${viewport.name}-${slug}-passed.png`);
          await page.screenshot({ fullPage: true, path: screenshot });
          console.log(`captured ${screenshot}`);
        }
        results.push({ role: role.name, route, screenshot, status: "passed", viewport: viewport.name });
      } catch (error) {
        const slug = route.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") || "home";
        const screenshot = join(screenshotDir, `${role.name}-${viewport.name}-${slug}.png`);
        await page.screenshot({ fullPage: true, path: screenshot }).catch(() => undefined);
        const browserContext = browserProblems.length ? ` | browser: ${browserProblems.join(" | ")}` : "";
        const failure = { error: `${error.message}${browserContext}`, role: role.name, route, screenshot, status: "failed", viewport: viewport.name };
        failures.push(failure);
        results.push(failure);
      } finally {
        checks += 1;
        await page.close();
      }
    }

    console.log(`checked ${role.name} ${viewport.name}: ${routes.length} routes`);
    await context.close();
  }

  if (!onlyRoute && !onlyViewport) {
    const authorizationViewport = viewports.find((viewport) => viewport.name === "desktop-compact");
    const context = await browser.newContext({ viewport: authorizationViewport });
    await context.addCookies([{
      name: "ncss_session",
      url: baseUrl,
      value: sessionCookie(role.account),
    }]);

    for (const route of role.deniedRoutes) {
      const page = await context.newPage();
      try {
        const response = await page.goto(new URL(route, baseUrl).toString(), { timeout: 60_000, waitUntil: "domcontentloaded" });
        await page.waitForURL((url) => url.pathname === role.home, { timeout: 10_000 });
        const finalPath = new URL(page.url()).pathname;
        if (!response || response.status() >= 400 || finalPath !== role.home) {
          throw new Error(`expected authorization redirect to ${role.home}, received ${response?.status() ?? "none"} at ${finalPath}`);
        }
        results.push({
          expectedPath: role.home,
          role: role.name,
          route,
          screenshot: null,
          status: "passed",
          type: "authorization",
          viewport: authorizationViewport.name,
        });
      } catch (error) {
        const slug = route.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") || "home";
        const screenshot = join(screenshotDir, `${role.name}-authorization-${slug}.png`);
        await page.screenshot({ fullPage: true, path: screenshot }).catch(() => undefined);
        const failure = {
          error: error.message,
          expectedPath: role.home,
          role: role.name,
          route,
          screenshot,
          status: "failed",
          type: "authorization",
          viewport: authorizationViewport.name,
        };
        failures.push(failure);
        results.push(failure);
      } finally {
        checks += 1;
        await page.close();
      }
    }

    console.log(`checked ${role.name} authorization: ${role.deniedRoutes.length} denied routes`);
    await context.close();
  }
}

await browser.close();
if (qaAnnouncementId) {
  await pool.execute("DELETE FROM announcement_daily_dismissals WHERE announcement_id=:id", { id: qaAnnouncementId });
  await pool.execute("DELETE FROM announcements WHERE id=:id", { id: qaAnnouncementId });
}
if (qaFollowupAnnouncementId) {
  await pool.execute("DELETE FROM announcement_daily_dismissals WHERE announcement_id=:id", { id: qaFollowupAnnouncementId });
  await pool.execute("DELETE FROM announcements WHERE id=:id", { id: qaFollowupAnnouncementId });
}
if (qaCalendarEventId) {
  await pool.execute("DELETE FROM calendar_event_daily_dismissals WHERE calendar_event_id=:id", { id: qaCalendarEventId });
  await pool.execute("DELETE FROM school_calendar_events WHERE id=:id", { id: qaCalendarEventId });
}
if (exerciseAnnouncementManagement) {
  const [managedRows] = await pool.execute(
    "SELECT id FROM announcements WHERE title LIKE :titlePrefix",
    { titlePrefix: `${qaManagedAnnouncementTitle}%` },
  );
  for (const row of managedRows) {
    await pool.execute("DELETE FROM announcement_daily_dismissals WHERE announcement_id=:id", { id: row.id });
    await pool.execute("DELETE FROM announcements WHERE id=:id", { id: row.id });
  }
}
await pool.end();
const completedAt = new Date();
const reportPath = join(screenshotDir, "report.json");
writeFileSync(reportPath, `${JSON.stringify({
  baseUrl,
  checks,
  completedAt: completedAt.toISOString(),
  durationMs: completedAt.getTime() - startedAt.getTime(),
  failed: failures.length,
  filters: {
    authorizationOnly,
    exerciseAnnouncementPopup,
    exerciseAnnouncementManagement,
    exerciseStudentProfileSave,
    releaseMatrix,
    role: onlyRole || null,
    route: onlyRoute || null,
    viewport: onlyViewport || null,
  },
  results,
  startedAt: startedAt.toISOString(),
}, null, 2)}\n`, "utf8");
console.log(`completed ${checks} authenticated UI checks`);
console.log(`QA report: ${reportPath}`);
if (failures.length) {
  console.error(JSON.stringify(failures, null, 2));
  process.exitCode = 1;
} else {
  console.log("all authenticated UI checks passed");
}
