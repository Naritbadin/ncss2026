import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import nextEnv from "@next/env";
import { chromium, expect } from "@playwright/test";
import mysql from "mysql2/promise";

nextEnv.loadEnvConfig(process.cwd());
const baseUrl = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3102";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(baseUrl).hostname), "LOCALHOST_ONLY");
const url = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname)
  && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(url.pathname), "TEST_DATABASE_REQUIRED");
url.searchParams.delete("ssl-mode");
const db = await mysql.createConnection(url.toString());
const token = randomBytes(5).toString("hex");
const userIds = [];
const roomIds = [];
const studentIds = [];
const accountIds = [];
let targetYearId;
let browser;
let sourceYear;
let baselineTerms;
let locked = false;
let historicalSessionId;
let historicalRoundId;
const rollbackReferences = [];
try {
  const [[lock]] = await db.query("SELECT GET_LOCK('qa_academic_year_workflow',0) acquired");
  assert.equal(Number(lock.acquired), 1, "ANOTHER_YEAR_QA_IS_RUNNING");
  locked = true;
  for (const table of ["students", "classrooms", "student_enrollments"]) {
    const [[count]] = await db.query(`SELECT COUNT(*) count FROM ${table}`);
    assert.equal(Number(count.count), 0, "EMPTY_TEST_SCHOOL_REQUIRED");
  }
  const [years] = await db.query("SELECT id,buddhist_year,is_active,DATE_FORMAT(starts_on,'%Y-%m-%d') starts_on FROM academic_years");
  assert.equal(years.length, 1, "SINGLE_BASELINE_YEAR_REQUIRED");
  assert.equal(Number(years[0].is_active), 1);
  sourceYear = years[0];
  [baselineTerms] = await db.query("SELECT id,is_active FROM terms");
  for (const role of ["admin", "teacher", "executive"]) {
    const [user] = await db.execute("INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(?,?,'นาย','QA','Academic Year',?)", [`qa_year_${role}_${token}`, `disabled-${token}`, role]);
    userIds.push(user.insertId);
  }
  await db.execute("INSERT INTO teachers(user_id,employee_code,prefix,firstname,lastname,position_name,employment_status) VALUES(?,?,'นาย','QA','Advisor','ครู','ปฏิบัติงาน')", [userIds[1], `QAY${token}`]);
  for (const level of ["ม.1", "ม.6"]) {
    const [room] = await db.execute("INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,?,1,?)", [sourceYear.id, level, `${level}/1`]);
    roomIds.push(room.insertId);
  }
  await db.execute("INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary) VALUES(?,?,TRUE)", [roomIds[0], userIds[1]]);
  for (const [index, level, status, code] of [[0, "ม.1", "กำลังศึกษา", "studying"], [1, "ม.6", "กำลังศึกษา", "studying"], [2, "ม.1", "จำหน่าย", "suspended"]]) {
    const [student] = await db.execute("INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code) VALUES(?,'เด็กชาย','นักเรียน','ทดสอบปี',?,1,?,?,?)", [`QAY${index}${token}`, level, userIds[1], status, code]);
    studentIds.push(student.insertId);
    await db.execute("INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status,enrolled_at) VALUES(?,?,?,?,?,'2026-05-01')", [sourceYear.id, student.insertId, roomIds[index === 1 ? 1 : 0], index + 1, code === "studying" ? "กำลังศึกษา" : "พักการเรียน"]);
    const [account] = await db.execute("INSERT INTO student_accounts(student_id,username,password_hash,session_version,locked_at) VALUES(?,?,?,4,?)", [student.insertId, `qa_year_student_${index}_${token}`, `disabled-${token}`, code === "studying" ? null : "2026-05-01 00:00:00"]);
    accountIds.push(account.insertId);
  }
  const [oldEnrollments] = await db.query("SELECT * FROM student_enrollments WHERE academic_year_id=? ORDER BY id", [sourceYear.id]);
  const oldTerm = baselineTerms.find(term => Number(term.is_active) === 1);
  assert.ok(oldTerm, "BASELINE_ACTIVE_TERM_REQUIRED");
  const [attendance] = await db.execute("INSERT INTO student_attendance_sessions(attendance_date,academic_year_id,term_id,classroom_id,homeroom_teacher_id,status) VALUES(?,?,?,?,?,'submitted')", [sourceYear.starts_on, sourceYear.id, oldTerm.id, roomIds[0], userIds[1]]);
  historicalSessionId = attendance.insertId;
  await db.execute("INSERT INTO student_attendance_records(session_id,student_id,status,note,recorded_by_teacher_id) VALUES(?,?,'ขาด',?,?)", [historicalSessionId, studentIds[0], `QA ประวัติเช็กชื่อ ${token}`, userIds[1]]);
  await db.execute("INSERT INTO student_health_records(student_id,academic_year_id,term_id,weight_kg,height_cm,recorded_at) VALUES(?,?,?,42.50,155.00,?)", [studentIds[0], sourceYear.id, oldTerm.id, sourceYear.starts_on]);
  await db.execute("INSERT INTO student_health_records(student_id,academic_year_id,term_id,weight_kg,height_cm,recorded_at) VALUES(?,?,?,58.25,170.00,?)", [studentIds[1], sourceYear.id, oldTerm.id, sourceYear.starts_on]);
  const [round] = await db.execute("INSERT INTO sdq_rounds(academic_year_id,term_id,name,starts_on,ends_on,status,created_by_user_id) VALUES(?,?,?,?,?,'closed',?)", [sourceYear.id, oldTerm.id, `QA SDQ ปีเดิม ${token}`, sourceYear.starts_on, sourceYear.starts_on, userIds[0]]);
  historicalRoundId = round.insertId;
  await db.execute("INSERT INTO sdq_assessments(round_id,student_id,evaluator_role,evaluator_user_id,status,total_difficulties_score,total_difficulties_result,submitted_at) VALUES(?,?,'teacher',?,'submitted',8,'normal',NOW())", [historicalRoundId, studentIds[0], userIds[1]]);
  const session = (userId, accountType = "staff", sessionVersion = 0) => {
    const payload = Buffer.from(JSON.stringify({ accountType, userId, sessionVersion, issuedAt: Date.now() })).toString("base64url");
    return `${payload}.${createHmac("sha256", process.env.AUTH_SECRET).update(payload).digest("hex")}`;
  };
  browser = await chromium.launch();
  const viewport = process.env.QA_MOBILE === "1" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const context = await browser.newContext({ viewport });
  await context.addCookies([{ name: "ncss_session", url: baseUrl, value: session(userIds[0]) }]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("dialog", dialog => dialog.accept());
  async function step(number) {
    await page.goto(`${baseUrl}/admin/academic-year?step=${number}`, { waitUntil: "domcontentloaded" });
    // Mobile hides the account header, but its fixture identity must still match.
    await expect(page.getByText(`qa_year_admin_${token}`, { exact: true })).toHaveCount(1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "NO_HORIZONTAL_OVERFLOW");
  }
  async function submit(label, expectedStatus = 200) {
    const button = page.getByRole("button", { name: label, exact: true });
    const [response] = await Promise.all([
      page.waitForResponse(response => response.request().method() === "POST" && Boolean(response.request().headers()["next-action"])),
      button.click(),
    ]);
    assert.equal(response.status(), expectedStatus);
    return response.request();
  }
  await step(1);
  await submit("เตรียมปีการศึกษาใหม่");
  // Capture the generated ID before UI assertions so cleanup also covers UI failures.
  const [[prepared]] = await db.query("SELECT id,is_active FROM academic_years WHERE buddhist_year=?", [Number(sourceYear.buddhist_year) + 1]);
  assert.ok(prepared);
  targetYearId = prepared.id;
  await expect(page.getByRole("button", { name: "เตรียมปีการศึกษาใหม่", exact: true })).toBeEnabled({ timeout: 15000 });
  assert.equal(Number(prepared.is_active), 0);
  const [rooms] = await db.query("SELECT class_level,room FROM classrooms WHERE academic_year_id=? ORDER BY class_level,room", [targetYearId]);
  assert.deepEqual(rooms.map(row => `${row.class_level}/${row.room}`), ["ม.1/1", "ม.2/1", "ม.6/1"]);
  const [[copied]] = await db.query("SELECT COUNT(*) count FROM classroom_advisors ca JOIN classrooms c ON c.id=ca.classroom_id WHERE c.academic_year_id=? AND ca.teacher_user_id=? AND ca.is_primary=TRUE", [targetYearId, userIds[1]]);
  assert.equal(Number(copied.count), 1);
  const [[terms]] = await db.query("SELECT COUNT(*) count,SUM(is_active) active_count FROM terms WHERE academic_year_id=?", [targetYearId]);
  assert.equal(Number(terms.count), 2);
  assert.equal(Number(terms.active_count), 0);
  console.log("YEAR_PREPARE_THROUGH_UI=PASSED");
  await step(4);
  const rollbackForm = page.locator("form").filter({ has: page.getByRole("button", { name: "ย้อนกลับปีเตรียม", exact: true }) });
  const [[targetTerm]] = await db.query("SELECT id FROM terms WHERE academic_year_id=? AND term_no=1", [targetYearId]);
  const [[targetRoom]] = await db.query("SELECT id FROM classrooms WHERE academic_year_id=? AND class_level='ม.1'", [targetYearId]);
  const referenceCases = [
    ["student_attendance_sessions", "INSERT INTO student_attendance_sessions(attendance_date,academic_year_id,term_id,classroom_id,homeroom_teacher_id) VALUES('2027-05-01',?,?,?,?)", [targetYearId, targetTerm.id, targetRoom.id, userIds[1]]],
    ["student_health_records", "INSERT INTO student_health_records(student_id,academic_year_id,term_id,weight_kg,deleted_at) VALUES(?,?,?,45,NOW())", [studentIds[0], targetYearId, targetTerm.id]],
    ["student_enrollment_history", "INSERT INTO student_enrollment_history(student_id,academic_year_id,classroom_id,enrolled_at,exited_at,exit_reason) VALUES(?,?,?,'2027-05-01','2027-05-02','QA')", [studentIds[0], targetYearId, targetRoom.id]],
    ["home_visit_records", "INSERT INTO home_visit_records(student_id,academic_year_id,visit_date,visitor_user_id) VALUES(?,?,'2027-05-01',?)", [studentIds[0], targetYearId, userIds[1]]],
    ["student_support_cases", "INSERT INTO student_support_cases(student_id,academic_year_id,case_type,title,deleted_at) VALUES(?,?,'QA','QA rollback dependency',NOW())", [studentIds[0], targetYearId]],
    ["student_status_history", "INSERT INTO student_status_history(student_id,academic_year_id,new_status_code,changed_on) VALUES(?,?,'studying','2027-05-01')", [studentIds[0], targetYearId]],
    ["sdq_rounds", "INSERT INTO sdq_rounds(academic_year_id,term_id,name,starts_on,ends_on) VALUES(?,?,?,'2027-05-01','2027-05-02')", [targetYearId, targetTerm.id, `QA rollback SDQ ${token}`]],
  ];
  const [beforeRollbackRooms] = await db.query("SELECT * FROM classrooms WHERE academic_year_id=? ORDER BY id", [targetYearId]);
  for (const [table, sql, values] of referenceCases) {
    const [reference] = await db.execute(sql, values);
    rollbackReferences.push({ table, id: reference.insertId });
    await rollbackForm.locator('[name="reason"]').fill(`QA ต้องรักษาข้อมูล ${table}`);
    await submit("ย้อนกลับปีเตรียม", 500);
    await expect(rollbackForm.getByRole("alert")).toContainText("ไม่สามารถย้อนกลับปีเตรียมได้");
    await expect(rollbackForm.getByRole("button", { name: "ย้อนกลับปีเตรียม", exact: true })).toBeEnabled();
    const [[retained]] = await db.query(`SELECT COUNT(*) count FROM ${table} WHERE id=?`, [reference.insertId]);
    assert.equal(Number(retained.count), 1, `${table} must survive denied rollback`);
    const [afterRollbackRooms] = await db.query("SELECT * FROM classrooms WHERE academic_year_id=? ORDER BY id", [targetYearId]);
    assert.deepEqual(afterRollbackRooms, beforeRollbackRooms, "denied rollback must preserve every prepared classroom");
    const [[noAudit]] = await db.query("SELECT COUNT(*) count FROM audit_logs WHERE actor_user_id=? AND action='rollback_prepared_academic_year'", [userIds[0]]);
    assert.equal(Number(noAudit.count), 0, "failed rollback must not leave a successful audit entry");
    await db.execute(`DELETE FROM ${table} WHERE id=?`, [reference.insertId]);
    console.log(`ROLLBACK_REFERENCE_PROTECTED=${table}`);
  }
  await rollbackForm.locator('[name="reason"]').fill("QA ย้อนกลับปีจำลอง");
  const rollbackRequest = await submit("ย้อนกลับปีเตรียม");
  await expect(page.getByRole("button", { name: "ย้อนกลับปีเตรียม", exact: true })).toHaveCount(0);
  const [[removed]] = await db.query("SELECT COUNT(*) count FROM academic_years WHERE id=?", [targetYearId]);
  assert.equal(Number(removed.count), 0);
  const [[active]] = await db.query("SELECT id FROM academic_years WHERE is_active=TRUE");
  assert.equal(Number(active.id), Number(sourceYear.id));
  console.log("YEAR_ROLLBACK_THROUGH_UI=PASSED");
  await step(1);
  const prepareRequest = await submit("เตรียมปีการศึกษาใหม่");
  const [[secondYear]] = await db.query("SELECT id FROM academic_years WHERE buddhist_year=?", [Number(sourceYear.buddhist_year) + 1]);
  targetYearId = secondYear.id;
  await step(4);
  await expect(page.getByRole("button", { name: "สลับปีใช้งาน", exact: true })).toBeDisabled();
  await step(3);
  const promoteForm = page.locator("form").filter({ has: page.getByRole("button", { name: "เลื่อนชั้น", exact: true }) });
  let promoteRequest;
  for (let run = 0; run < 2; run++) {
    await promoteForm.locator('[name="reason"]').fill("QA เลื่อนชั้นจำลอง");
    promoteRequest = await submit("เลื่อนชั้น");
    const [[savedPromotion]] = await db.query("SELECT COUNT(*) count FROM student_enrollments WHERE academic_year_id=?", [targetYearId]);
    assert.equal(Number(savedPromotion.count), 1, "promotion must commit before UI confirmation");
    console.log(`PROMOTION_COMMITTED_RUN=${run + 1}`);
    await expect(page.getByRole("button", { name: "เลื่อนชั้น", exact: true })).toBeEnabled({ timeout: 15000 });
  }
  const [enrolled] = await db.query("SELECT se.student_id,se.student_number,c.class_level,c.room FROM student_enrollments se JOIN classrooms c ON c.id=se.classroom_id WHERE se.academic_year_id=?", [targetYearId]);
  assert.equal(enrolled.length, 1, "rerun must not duplicate or promote inactive/graduating students");
  assert.equal(Number(enrolled[0].student_id), studentIds[0]);
  assert.equal(enrolled[0].class_level, "ม.2");
  assert.equal(Number(enrolled[0].room), 1);
  assert.equal(Number(enrolled[0].student_number), 1);
  const [[beforeActivation]] = await db.query("SELECT class_level FROM students WHERE id=?", [studentIds[0]]);
  assert.equal(beforeActivation.class_level, "ม.1", "preparation must not change current placement");
  console.log("YEAR_PROMOTION_IDEMPOTENT=PASSED");
  // A pupil can leave after preparation but before activation. Old prepared
  // enrollments must never silently reactivate that pupil or unlock the account.
  await db.execute("UPDATE students SET current_status_code='suspended',status='จำหน่าย' WHERE id=?", [studentIds[0]]);
  await db.execute("UPDATE student_enrollments SET status='พักการเรียน' WHERE student_id=? AND academic_year_id=?", [studentIds[0], sourceYear.id]);
  await db.execute("UPDATE student_accounts SET locked_at='2026-05-01 00:00:00' WHERE student_id=?", [studentIds[0]]);
  await step(4);
  const staleForm = page.locator("form").filter({ has: page.getByRole("button", { name: "สลับปีใช้งาน", exact: true }) });
  await staleForm.locator('[name="reason"]').fill("QA ต้องไม่คืนสถานะนักเรียนที่พักเรียนระหว่างเตรียมปี");
  await submit("สลับปีใช้งาน", 500);
  const [[stillOldYear]] = await db.query("SELECT id FROM academic_years WHERE is_active=TRUE");
  assert.equal(Number(stillOldYear.id), Number(sourceYear.id), "stale prepared enrollment must block activation");
  const [[stillSuspended]] = await db.query("SELECT s.current_status_code,sa.locked_at,sa.session_version FROM students s JOIN student_accounts sa ON sa.student_id=s.id WHERE s.id=?", [studentIds[0]]);
  assert.equal(stillSuspended.current_status_code, "suspended");
  assert.ok(stillSuspended.locked_at);
  assert.equal(Number(stillSuspended.session_version), 4);
  await expect(staleForm.getByRole("alert")).toBeVisible();
  await db.execute("UPDATE students SET current_status_code='studying',status='กำลังศึกษา' WHERE id=?", [studentIds[0]]);
  await db.execute("UPDATE student_enrollments SET status='กำลังศึกษา' WHERE student_id=? AND academic_year_id=?", [studentIds[0], sourceYear.id]);
  await db.execute("UPDATE student_accounts SET locked_at=NULL WHERE student_id=?", [studentIds[0]]);
  console.log("YEAR_STALE_ENROLLMENT_BLOCKED=PASSED");
  await step(4);
  const activateForm = page.locator("form").filter({ has: page.getByRole("button", { name: "สลับปีใช้งาน", exact: true }) });
  await activateForm.locator('[name="reason"]').fill("QA เปิดปีจำลอง");
  const activateRequest = await submit("สลับปีใช้งาน");
  await expect(page.getByRole("button", { name: "สลับปีใช้งาน", exact: true })).toHaveCount(0);
  const [activeYears] = await db.query("SELECT id FROM academic_years WHERE is_active=TRUE");
  assert.deepEqual(activeYears.map(row => Number(row.id)), [Number(targetYearId)]);
  const [activeTerms] = await db.query("SELECT academic_year_id,term_no FROM terms WHERE is_active=TRUE");
  assert.equal(activeTerms.length, 1);
  assert.equal(Number(activeTerms[0].academic_year_id), Number(targetYearId));
  assert.equal(Number(activeTerms[0].term_no), 1);
  const [students] = await db.query("SELECT s.id,s.current_status_code,s.class_level,s.room,sa.password_hash,sa.session_version,sa.locked_at FROM students s JOIN student_accounts sa ON sa.student_id=s.id ORDER BY s.id");
  assert.equal(students[0].class_level, "ม.2");
  assert.equal(students[0].current_status_code, "studying");
  assert.equal(Number(students[0].session_version), 5);
  assert.equal(students[0].locked_at, null);
  assert.equal(students[1].current_status_code, "graduated");
  assert.equal(Number(students[1].room), 0);
  assert.ok(students[1].locked_at);
  assert.equal(Number(students[1].session_version), 5);
  assert.equal(students[2].current_status_code, "suspended");
  assert.ok(students[2].locked_at);
  assert.equal(Number(students[2].session_version), 4);
  for (const student of students) assert.equal(student.password_hash, `disabled-${token}`);
  const [preservedEnrollments] = await db.query("SELECT * FROM student_enrollments WHERE academic_year_id=? ORDER BY id", [sourceYear.id]);
  assert.deepEqual(preservedEnrollments, oldEnrollments, "prior-year enrollment history must remain unchanged");
  for (const [index, version, allowed] of [[0, 4, false], [0, 5, true], [1, 5, false], [2, 4, false]]) {
    const portal = await context.request.get(`${baseUrl}/student/attendance`, { headers: { cookie: `ncss_session=${session(accountIds[index], "student", version)}` }, maxRedirects: 0 });
    if (allowed) assert.equal(portal.status(), 200, "promoted pupil can log in with a fresh session");
    else assert.equal(portal.headers().location, "/login", "old sessions, graduated and suspended pupils cannot enter");
  }
  for (const request of [prepareRequest, promoteRequest, rollbackRequest, activateRequest]) {
    const denied = await context.request.post(request.url(), { data: request.postDataBuffer(), headers: { cookie: `ncss_session=${session(userIds[1])}`, "content-type": request.headers()["content-type"], "next-action": request.headers()["next-action"], origin: baseUrl }, maxRedirects: 0 });
    assert.ok(denied.headers()["x-action-redirect"]?.startsWith("/teacher") || denied.headers().location === "/teacher", "teacher cannot invoke admin year actions");
  }
  // The agreed exception workflow is an individual move after activation.
  const [differentRoom] = await db.execute("INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.2',2,'ม.2/2')", [targetYearId]);
  await page.goto(`${baseUrl}/people/students/${studentIds[0]}#student-classroom-form`, { waitUntil: "domcontentloaded" });
  const moveForm = page.locator("#student-classroom-form form");
  await moveForm.locator('[name="classroomId"]').selectOption(String(differentRoom.insertId));
  await moveForm.locator('[name="studentNumber"]').fill("7");
  await moveForm.locator('[name="reason"]').fill("QA ย้ายรายคนหลังเปิดปีใหม่");
  await submit("บันทึกห้อง/เลขที่");
  const [[committedMove]] = await db.query("SELECT classroom_id,student_number FROM student_enrollments WHERE student_id=? AND academic_year_id=?", [studentIds[0], targetYearId]);
  assert.equal(Number(committedMove.classroom_id), Number(differentRoom.insertId));
  assert.equal(Number(committedMove.student_number), 7);
  console.log("POST_ACTIVATION_MOVE_COMMITTED=YES");
  await expect(moveForm.getByRole("status")).toHaveText("บันทึกการจัดห้องนักเรียนเรียบร้อยแล้ว", { timeout: 15000 });
  await expect(moveForm.getByRole("button", { name: "บันทึกห้อง/เลขที่", exact: true })).toBeEnabled();
  const [[moved]] = await db.query("SELECT s.class_level,s.room,se.classroom_id,se.student_number FROM students s JOIN student_enrollments se ON se.student_id=s.id WHERE s.id=? AND se.academic_year_id=?", [studentIds[0], targetYearId]);
  assert.equal(moved.class_level, "ม.2");
  assert.equal(Number(moved.room), 2);
  assert.equal(Number(moved.classroom_id), Number(differentRoom.insertId));
  assert.equal(Number(moved.student_number), 7);
  const [stillOldEnrollments] = await db.query("SELECT * FROM student_enrollments WHERE academic_year_id=? ORDER BY id", [sourceYear.id]);
  assert.deepEqual(stillOldEnrollments, oldEnrollments, "individual move must only affect the new year");
  console.log("YEAR_POST_ACTIVATION_MOVE=PASSED");
  const historicalRoutes = [
    [`/reports/attendance/students/${studentIds[0]}?classroomId=${roomIds[0]}&month=${sourceYear.starts_on.slice(0, 7)}`, `QA ประวัติเช็กชื่อ ${token}`],
    [`/reports/sdq/students/${studentIds[0]}`, `QA SDQ ปีเดิม ${token}`],
    [`/student-care/students/${studentIds[0]}?view=history`, "42.50"],
    [`/student-care/students/${studentIds[1]}?view=history`, "58.25"],
  ];
  for (const [route, text] of historicalRoutes) {
    const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200, route);
    await expect(page.locator("main")).toContainText(text);
    if (route.includes(`/student-care/students/${studentIds[1]}`)) {
      await expect(page.locator("main")).toContainText("เปิดให้อ่านประวัติเท่านั้น");
      await expect(page.getByRole("link", { name: "เพิ่มบันทึก", exact: true })).toHaveCount(0);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "historical detail must fit the viewport");
  }
  const csv = await context.request.get(`${baseUrl}/reports/export/student-attendance.csv?view=daily&date=${sourceYear.starts_on}&classroomId=${roomIds[0]}`);
  assert.equal(csv.status(), 200);
  assert.ok((await csv.text()).includes(`QAY0${token}`), "old-year CSV must retain the pupil after promotion and move");
  const executiveHistory = await context.request.get(`${baseUrl}/student-care/students/${studentIds[1]}?view=record`, { headers: { cookie: `ncss_session=${session(userIds[2])}` } });
  assert.equal(executiveHistory.status(), 200);
  assert.ok((await executiveHistory.text()).includes("58.25"), "executive can read graduated pupil history");
  console.log("YEAR_HISTORICAL_ATTENDANCE_SDQ_CARE=PASSED");
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ viewport, prepare: "passed", rollback: "passed", promotionRerun: "passed", activation: "passed", postActivationMove: "passed", historicalAttendanceSdqCare: "passed", historicalCsv: "passed", oldYearHistory: "passed", inactiveStudent: "passed", staleEnrollmentBlocked: "passed", graduation: "passed", studentPortalSessions: "passed", teacherDeniedActions: 4 }));
} finally {
  await browser?.close();
  if (sourceYear && baselineTerms) {
    await db.beginTransaction();
    try {
      for (const reference of rollbackReferences) await db.execute(`DELETE FROM ${reference.table} WHERE id=?`, [reference.id]);
      if (historicalSessionId) {
        await db.execute("DELETE FROM student_attendance_records WHERE session_id=?", [historicalSessionId]);
        await db.execute("DELETE FROM student_attendance_sessions WHERE id=?", [historicalSessionId]);
      }
      if (historicalRoundId) {
        await db.execute("DELETE FROM sdq_assessments WHERE round_id=?", [historicalRoundId]);
        await db.execute("DELETE FROM sdq_rounds WHERE id=?", [historicalRoundId]);
      }
      for (const id of studentIds) {
        await db.execute("DELETE FROM student_health_records WHERE student_id=?", [id]);
        await db.execute("DELETE FROM student_status_history WHERE student_id=?", [id]);
        await db.execute("DELETE FROM student_enrollment_history WHERE student_id=?", [id]);
        await db.execute("DELETE FROM student_accounts WHERE student_id=?", [id]);
        await db.execute("DELETE FROM student_enrollments WHERE student_id=?", [id]);
        await db.execute("DELETE FROM students WHERE id=?", [id]);
      }
      // Only the baseline and this run's generated year can exist after preconditions.
      const [targets] = await db.query("SELECT id FROM academic_years WHERE buddhist_year=?", [Number(sourceYear.buddhist_year) + 1]);
      for (const target of targets) {
        await db.execute("UPDATE academic_years SET is_active=FALSE WHERE id=?", [target.id]);
        await db.execute("DELETE ca FROM classroom_advisors ca JOIN classrooms c ON c.id=ca.classroom_id WHERE c.academic_year_id=?", [target.id]);
        await db.execute("DELETE FROM student_enrollments WHERE academic_year_id=?", [target.id]);
        await db.execute("DELETE FROM classrooms WHERE academic_year_id=?", [target.id]);
        await db.execute("DELETE FROM terms WHERE academic_year_id=?", [target.id]);
        await db.execute("DELETE FROM academic_years WHERE id=?", [target.id]);
      }
      await db.execute("UPDATE academic_years SET is_active=TRUE WHERE id=?", [sourceYear.id]);
      for (const term of baselineTerms) await db.execute("UPDATE terms SET is_active=? WHERE id=?", [term.is_active, term.id]);
      for (const id of roomIds) {
        await db.execute("DELETE FROM classroom_advisors WHERE classroom_id=?", [id]);
        await db.execute("DELETE FROM classrooms WHERE id=?", [id]);
      }
      for (const id of userIds) {
        await db.execute("DELETE FROM audit_logs WHERE actor_user_id=?", [id]);
        await db.execute("DELETE FROM teachers WHERE user_id=?", [id]);
        await db.execute("DELETE FROM users WHERE id=?", [id]);
      }
      await db.commit();
      console.log("YEAR_WORKFLOW_FIXTURE_CLEANUP=COMPLETE");
    } catch (error) {
      await db.rollback();
      throw error;
    }
  }
  if (locked) await db.query("SELECT RELEASE_LOCK('qa_academic_year_workflow')");
  await db.end();
}
