import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";

import nextEnv from "@next/env";
import { chromium, expect } from "@playwright/test";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());
const baseUrl = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3102";
const url = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(["localhost", "127.0.0.1"].includes(new URL(baseUrl).hostname), "LOCALHOST_ONLY");
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname)
  && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(url.pathname), "TEST_DATABASE_REQUIRED");
url.searchParams.delete("ssl-mode");

const db = await mysql.createConnection(url.toString());
const token = randomBytes(5).toString("hex");
const roundName = `QA SDQ ${token}`;
const userIds = [];
const roomIds = [];
const studentIds = [];
const studentAccountIds = [];
const roundIds = [];
let browser;

function thaiDate(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year + 543}`;
}

function session(id, accountType = "staff") {
  const payload = Buffer.from(JSON.stringify({
    accountType,
    issuedAt: Date.now(),
    sessionVersion: 0,
    userId: id,
  })).toString("base64url");
  return `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}`;
}

async function answerSdq(page) {
  for (let group = 0; group < 5; group++) {
    for (let question = group * 5 + 1; question <= group * 5 + 5; question++) {
      await page.locator(`input[name="q${question}"][value="0"]`).check();
    }
    await page.locator('[data-sdq-action="next"]').click();
  }
  await page.locator('input[name="impact_problem"][value="0"]').check();
}

try {
  const [[configuration]] = await db.query(
    `SELECT ay.id academic_year_id,t.id term_id,
            DATE_FORMAT(UTC_TIMESTAMP() + INTERVAL 7 HOUR,'%Y-%m-%d') today,
            DATE_FORMAT(t.starts_on,'%Y-%m-%d') term_starts_on,
            DATE_FORMAT(t.ends_on,'%Y-%m-%d') term_ends_on
     FROM academic_years ay
     INNER JOIN terms t ON t.academic_year_id=ay.id
       AND t.starts_on<=DATE(UTC_TIMESTAMP() + INTERVAL 7 HOUR)
       AND t.ends_on>=DATE(UTC_TIMESTAMP() + INTERVAL 7 HOUR)
     WHERE ay.is_active=TRUE ORDER BY t.starts_on DESC LIMIT 1`,
  );
  assert.ok(configuration, "CURRENT_YEAR_TERM_REQUIRED");
  assert.ok(configuration.today >= configuration.term_starts_on && configuration.today <= configuration.term_ends_on, "TODAY_MUST_BE_IN_SELECTED_TERM");
  const [[openRound]] = await db.query(
    `SELECT id FROM sdq_rounds
     WHERE status='open' AND starts_on<=? AND ends_on>=? LIMIT 1`,
    [configuration.today, configuration.today],
  );
  assert.equal(openRound, undefined, "ISOLATED_TEST_DATABASE_WITHOUT_OPEN_SDQ_ROUND_REQUIRED");
  const [[questions]] = await db.query("SELECT COUNT(*) count FROM sdq_questions WHERE section='sdq' AND is_active=TRUE");
  assert.equal(Number(questions.count), 25, "SDQ_25_ACTIVE_QUESTIONS_REQUIRED");

  for (const role of ["admin", "teacher", "trainee", "executive"]) {
    const [user] = await db.execute(
      "INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','SDQ',?)",
      [`qa_sdq_${role}_${token}`, `disabled-${token}`, role],
    );
    userIds.push(user.insertId);
    if (["teacher", "trainee"].includes(role)) {
      await db.execute(
        "INSERT INTO teachers(user_id,employee_code,prefix,firstname,lastname,position_name,employment_status,training_starts_on,training_ends_on) VALUES(?,?,'นาย','QA','SDQ','ครู','ปฏิบัติงาน','2026-01-01','2027-12-31')",
        [user.insertId, `QAS${role === "teacher" ? "T" : "R"}${token}`],
      );
    }
  }
  for (let index = 0; index < 2; index++) {
    const [room] = await db.execute(
      "INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',?,?)",
      [configuration.academic_year_id, 81 + index, `ม.1/${81 + index}`],
    );
    roomIds.push(room.insertId);
    const [student] = await db.execute(
      "INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code) VALUES(?,'เด็กชาย','นักเรียน','ทดสอบ SDQ','ม.1',?,?,'กำลังศึกษา','studying')",
      [`QAS${index}${token}`, 81 + index, userIds[0]],
    );
    studentIds.push(student.insertId);
    await db.execute(
      "INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status) VALUES(?,?,?,1,'กำลังศึกษา')",
      [configuration.academic_year_id, student.insertId, room.insertId],
    );
    const [account] = await db.execute(
      "INSERT INTO student_accounts(student_id,username,password_hash,force_password_change) VALUES(?,?,?,FALSE)",
      [student.insertId, `qa_sdq_student_${index}_${token}`, `disabled-${token}`],
    );
    studentAccountIds.push(account.insertId);
  }
  const [traineeStudent] = await db.execute(
    "INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code) VALUES(?,'เด็กหญิง','นักเรียน','ฝึกสอน SDQ','ม.1',81,?,'กำลังศึกษา','studying')",
    [`QAS2${token}`, userIds[0]],
  );
  studentIds.push(traineeStudent.insertId);
  await db.execute(
    "INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status) VALUES(?,?,?,2,'กำลังศึกษา')",
    [configuration.academic_year_id, traineeStudent.insertId, roomIds[0]],
  );
  await db.execute(
    "INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary) VALUES(?,?,TRUE),(?,?,FALSE)",
    [roomIds[0], userIds[1], roomIds[0], userIds[2]],
  );

  browser = await chromium.launch();
  const viewport = process.env.QA_MOBILE === "1" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));

  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(userIds[0]) }]);
  await page.goto(`${baseUrl}/admin/sdq/rounds`, { waitUntil: "domcontentloaded" });
  const roundForm = page.locator("form").filter({ has: page.locator('[name="startsOn"]') });
  await roundForm.locator('[name="name"]').fill(roundName);
  await roundForm.locator('[name="academicYearId"]').selectOption(String(configuration.academic_year_id));
  await roundForm.locator('[name="termId"]').selectOption(String(configuration.term_id));
  await roundForm.locator('[name="status"]').selectOption("open");
  await roundForm.locator('[name="startsOn"]').fill(thaiDate(configuration.today));
  await roundForm.locator('[name="endsOn"]').fill(thaiDate(configuration.term_ends_on));
  const [createResponse] = await Promise.all([
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    roundForm.getByRole("button", { name: "สร้างรอบประเมิน", exact: true }).click(),
  ]);
  assert.equal(createResponse.status(), 200);
  const [[round]] = await db.query("SELECT id,status FROM sdq_rounds WHERE name=?", [roundName]);
  assert.equal(round.status, "open");
  roundIds.push(round.id);
  await expect(page).toHaveURL(urlValue => urlValue.pathname === "/admin/sdq/rounds" && urlValue.searchParams.get("success") === "created", { timeout: 15000 });
  console.log("SDQ_ROUND_OPENED_THROUGH_UI=PASSED");

  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(studentAccountIds[0], "student") }]);
  await page.goto(`${baseUrl}/student/sdq/self`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "นักเรียนประเมินตนเอง", exact: true })).toBeVisible();
  await answerSdq(page);
  const [submitResponse] = await Promise.all([
    page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
    page.locator('[data-sdq-action="submit"]').click(),
  ]);
  assert.equal(submitResponse.status(), 200);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(urlValue => urlValue.pathname === "/student/sdq/results" && urlValue.searchParams.get("success") === "submitted", { timeout: 15000 });
  const [[assessment]] = await db.query(
    "SELECT id,status,total_difficulties_score,impact_score FROM sdq_assessments WHERE round_id=? AND student_id=? AND evaluator_role='student'",
    [round.id, studentIds[0]],
  );
  assert.equal(assessment.status, "submitted");
  assert.equal(Number(assessment.impact_score), 0);
  const [[answerCount]] = await db.query("SELECT COUNT(*) count FROM sdq_answers WHERE assessment_id=?", [assessment.id]);
  assert.equal(Number(answerCount.count), 33);
  console.log("SDQ_STUDENT_SELF_SUBMITTED=PASSED");

  await page.goto(`${baseUrl}/student/sdq/parent`, { waitUntil: "domcontentloaded" });
  await page.locator('[name="evaluatorName"]').fill("ผู้ปกครอง QA");
  await page.locator('[name="evaluatorRelation"]').fill("มารดา");
  await answerSdq(page);
  await Promise.all([
    page.waitForURL(urlValue => urlValue.pathname === "/student/sdq/results" && urlValue.searchParams.get("success") === "submitted"),
    page.locator('[data-sdq-action="submit"]').click(),
  ]);
  const [[parentAssessment]] = await db.query(
    "SELECT id,evaluator_name,evaluator_relation,status FROM sdq_assessments WHERE round_id=? AND student_id=? AND evaluator_role='parent'",
    [round.id, studentIds[0]],
  );
  assert.equal(parentAssessment.evaluator_name, "ผู้ปกครอง QA");
  assert.equal(parentAssessment.evaluator_relation, "มารดา");
  assert.equal(parentAssessment.status, "submitted");
  console.log("SDQ_PARENT_SUBMITTED=PASSED");

  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(userIds[1]) }]);
  await page.goto(`${baseUrl}/sdq/teacher/assess/${studentIds[0]}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: /นักเรียน ทดสอบ SDQ/ })).toBeVisible();
  await answerSdq(page);
  await Promise.all([
    page.waitForURL(urlValue => urlValue.pathname === "/sdq/teacher" && urlValue.searchParams.get("success") === "submitted"),
    page.locator('[data-sdq-action="submit"]').click(),
  ]);
  const [[teacherAssessment]] = await db.query(
    "SELECT id,evaluator_user_id,status FROM sdq_assessments WHERE round_id=? AND student_id=? AND evaluator_role='teacher'",
    [round.id, studentIds[0]],
  );
  assert.equal(Number(teacherAssessment.evaluator_user_id), Number(userIds[1]));
  assert.equal(teacherAssessment.status, "submitted");
  console.log("SDQ_TEACHER_ADVISEE_SUBMITTED=PASSED");

  await page.goto(`${baseUrl}/sdq/teacher/assess/${studentIds[1]}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: /นักเรียน ทดสอบ SDQ/ })).toHaveCount(0);
  await expect(page.locator('input[name="q1"]')).toHaveCount(0);
  await expect(page.locator('[data-sdq-action="submit"]')).toHaveCount(0);
  console.log("SDQ_TEACHER_OUTSIDE_CLASSROOM_BLOCKED=PASSED");

  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(userIds[2]) }]);
  await page.goto(`${baseUrl}/sdq/teacher/assess/${studentIds[2]}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: /นักเรียน ฝึกสอน SDQ/ })).toBeVisible();
  await answerSdq(page);
  await Promise.all([
    page.waitForURL(urlValue => urlValue.pathname === "/sdq/teacher" && urlValue.searchParams.get("success") === "submitted"),
    page.locator('[data-sdq-action="submit"]').click(),
  ]);
  const [[traineeAssessment]] = await db.query(
    "SELECT evaluator_user_id,status FROM sdq_assessments WHERE round_id=? AND student_id=? AND evaluator_role='teacher'",
    [round.id, studentIds[2]],
  );
  assert.equal(Number(traineeAssessment.evaluator_user_id), Number(userIds[2]));
  assert.equal(traineeAssessment.status, "submitted");
  console.log("SDQ_TRAINEE_ADVISEE_SUBMITTED=PASSED");

  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(userIds[3]) }]);
  await page.goto(`${baseUrl}/reports/sdq`, { waitUntil: "domcontentloaded" });
  const reportRoomRole = process.env.QA_MOBILE === "1" ? "heading" : "cell";
  await expect(page.getByRole(reportRoomRole, { name: "ม.1/81", exact: true })).toBeVisible();
  await expect(page.getByRole(reportRoomRole, { name: "ม.1/82", exact: true })).toBeVisible();
  console.log("SDQ_EXECUTIVE_REPORT_READ=PASSED");
  for (const exportPath of [
    "/reports/export/sdq.csv?scope=classrooms&sdqFocus=all&tableView=overview",
    `/reports/export/sdq.csv?scope=students&classroomId=${roomIds[0]}&studentFocus=all&tableView=overview`,
  ]) {
    const response = await context.request.get(`${baseUrl}${exportPath}`);
    assert.equal(response.status(), 200, "executive can export SDQ CSV");
    const bytes = await response.body();
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], "SDQ CSV must include a UTF-8 BOM");
    const csv = bytes.toString("utf8").replace(/^\ufeff/, "");
    assert.ok(csv.includes(exportPath.includes("scope=students") ? token : "ม.1/81"));
  }
  for (const [role, id, expectedPath] of [
    ["teacher", userIds[1], "/teacher"],
    ["trainee", userIds[2], "/teacher"],
  ]) {
    const response = await context.request.get(
      `${baseUrl}/reports/export/sdq.csv?scope=classrooms`,
      { headers: { cookie: `ncss_session=${session(id)}` }, maxRedirects: 0 },
    );
    assert.equal(response.status(), 307, `${role} cannot export school-wide SDQ CSV`);
    assert.equal(new URL(response.headers().location, baseUrl).pathname, expectedPath);
  }
  const studentExport = await context.request.get(
    `${baseUrl}/reports/export/sdq.csv?scope=classrooms`,
    { headers: { cookie: `ncss_session=${session(studentAccountIds[0], "student")}` }, maxRedirects: 0 },
  );
  assert.equal(studentExport.status(), 307, "student cannot export SDQ CSV");
  assert.equal(new URL(studentExport.headers().location, baseUrl).pathname, "/student");
  const anonymousContext = await browser.newContext();
  const anonymousExport = await anonymousContext.request.get(
    `${baseUrl}/reports/export/sdq.csv?scope=classrooms`,
    { maxRedirects: 0 },
  );
  assert.equal(anonymousExport.status(), 307, "anonymous user must sign in before exporting SDQ CSV");
  assert.equal(new URL(anonymousExport.headers().location, baseUrl).pathname, "/login");
  await anonymousContext.close();
  console.log("SDQ_CSV_EXPORT_AND_PERMISSIONS=PASSED");

  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(userIds[0]) }]);
  await page.goto(`${baseUrl}/admin/sdq`, { waitUntil: "domcontentloaded" });
  const voidForm = page.locator("form").filter({ has: page.locator(`[name="assessmentId"][value="${assessment.id}"]`) });
  await voidForm.locator('[name="reason"]').fill("QA เปิดให้นักเรียนประเมินใหม่");
  await Promise.all([
    page.waitForURL(urlValue => urlValue.pathname === "/admin/sdq" && urlValue.searchParams.get("success") === "voided"),
    voidForm.getByRole("button", { name: "เปิดให้ประเมินใหม่", exact: true }).click(),
  ]);
  const [[voided]] = await db.query("SELECT status,voided_by_user_id,void_reason FROM sdq_assessments WHERE id=?", [assessment.id]);
  assert.equal(voided.status, "voided");
  assert.equal(Number(voided.voided_by_user_id), Number(userIds[0]));
  assert.equal(voided.void_reason, "QA เปิดให้นักเรียนประเมินใหม่");
  const [[voidAudit]] = await db.query("SELECT COUNT(*) count FROM audit_logs WHERE actor_user_id=? AND action='void_sdq_assessment' AND entity_id=?", [userIds[0], assessment.id]);
  assert.equal(Number(voidAudit.count), 1);
  console.log("SDQ_ADMIN_VOID_AND_AUDIT=PASSED");

  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(studentAccountIds[0], "student") }]);
  await page.goto(`${baseUrl}/student/sdq/self`, { waitUntil: "domcontentloaded" });
  await answerSdq(page);
  await Promise.all([
    page.waitForURL(urlValue => urlValue.pathname === "/student/sdq/results" && urlValue.searchParams.get("success") === "submitted"),
    page.locator('[data-sdq-action="submit"]').click(),
  ]);
  const [[resubmitted]] = await db.query("SELECT COUNT(*) count FROM sdq_assessments WHERE round_id=? AND student_id=? AND evaluator_role='student' AND status='submitted'", [round.id, studentIds[0]]);
  assert.equal(Number(resubmitted.count), 1);
  console.log("SDQ_STUDENT_RESUBMIT_AFTER_VOID=PASSED");

  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(userIds[0]) }]);
  await page.goto(`${baseUrl}/admin/sdq/rounds`, { waitUntil: "domcontentloaded" });
  const roundArticle = page.locator("article").filter({ has: page.getByRole("heading", { name: roundName, exact: true }) });
  const statusForm = roundArticle.locator("form");
  await statusForm.locator('[name="status"]').selectOption("closed");
  await Promise.all([
    page.waitForURL(urlValue => urlValue.pathname === "/admin/sdq/rounds" && urlValue.searchParams.get("success") === "updated"),
    statusForm.getByRole("button", { name: "บันทึกสถานะ", exact: true }).click(),
  ]);
  const [[closedRound]] = await db.query("SELECT status FROM sdq_rounds WHERE id=?", [round.id]);
  assert.equal(closedRound.status, "closed");
  console.log("SDQ_ROUND_CLOSED_THROUGH_UI=PASSED");

  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(studentAccountIds[1], "student") }]);
  await page.goto(`${baseUrl}/student/sdq/self`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "ยังไม่มีรอบประเมินที่เปิดอยู่", exact: true })).toBeVisible();
  await expect(page.locator('[data-sdq-action="submit"]')).toHaveCount(0);
  console.log("SDQ_CLOSED_ROUND_BLOCKS_NEW_SUBMISSION=PASSED");
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ viewport, tracer: "passed" }));
} finally {
  await browser?.close();
  const [discoveredRounds] = await db.query("SELECT id FROM sdq_rounds WHERE name=?", [roundName]);
  for (const discovered of discoveredRounds) {
    if (!roundIds.includes(discovered.id)) roundIds.push(discovered.id);
  }
  if (roundIds.length) {
    const [assessments] = await db.query("SELECT id FROM sdq_assessments WHERE round_id IN (?)", [roundIds]);
    for (const assessment of assessments) await db.execute("DELETE FROM sdq_answers WHERE assessment_id=?", [assessment.id]);
    await db.query("DELETE FROM sdq_assessments WHERE round_id IN (?)", [roundIds]);
    await db.query("DELETE FROM audit_logs WHERE entity_table IN ('sdq_rounds','sdq_assessments') AND entity_id IN (?)", [roundIds]);
    await db.query("DELETE FROM sdq_rounds WHERE id IN (?)", [roundIds]);
  }
  for (const id of studentIds) {
    await db.execute("DELETE FROM audit_logs WHERE actor_student_account_id IN (SELECT id FROM student_accounts WHERE student_id=?)", [id]);
    await db.execute("DELETE FROM student_accounts WHERE student_id=?", [id]);
    await db.execute("DELETE FROM student_enrollments WHERE student_id=?", [id]);
    await db.execute("DELETE FROM students WHERE id=?", [id]);
  }
  for (const id of roomIds) {
    await db.execute("DELETE FROM classroom_advisors WHERE classroom_id=?", [id]);
    await db.execute("DELETE FROM classrooms WHERE id=?", [id]);
  }
  for (const id of userIds) {
    await db.execute("DELETE FROM audit_logs WHERE actor_user_id=?", [id]);
    await db.execute("DELETE FROM teachers WHERE user_id=?", [id]);
    await db.execute("DELETE FROM users WHERE id=?", [id]);
  }
  await db.end();
  console.log("SDQ_FIXTURE_CLEANUP=COMPLETE");
}
