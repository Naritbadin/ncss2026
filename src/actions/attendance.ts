"use server";

import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { TEACHER_ATTENDANCE_STATUSES } from "@/lib/attendance-status";
import { db } from "@/lib/db";
import { bangkokNow, isWeekend, normalizeDateInput, timeToMinutes } from "@/lib/school-time";

type AttendanceStatus = "มาเรียน" | "สาย" | "ลาป่วย" | "ลากิจ" | "ขาด";
type StudentAttendanceInput = {
  studentId: number;
  status: AttendanceStatus;
  classroomId?: number;
  teacherId?: number;
};
export type ActionResult = {
  message: string;
  ok: boolean;
};
type ActiveTermRow = RowDataPacket & { academic_year_id: number; term_id: number };
type LastInsertIdRow = RowDataPacket & { sessionId: number };

function actionErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const messages: Record<string, string> = {
    ACTIVE_TERM_REQUIRED: "ยังไม่ได้กำหนดภาคเรียนที่ใช้งานอยู่ กรุณาตรวจสอบปีการศึกษาและภาคเรียน",
    ATTENDANCE_LOCKED: "เลยเวลาที่ครูสามารถแก้ไขการเช็คชื่อได้แล้ว กรุณาแจ้งผู้ดูแลระบบ",
    CLASSROOM_DENIED: "คุณไม่มีสิทธิ์เช็คชื่อห้องนี้ กรุณาตรวจสอบห้องที่ปรึกษา",
    EDIT_REASON_REQUIRED: "การแก้ไขข้อมูลที่บันทึกแล้วต้องระบุเหตุผลสำหรับ Audit Log",
    SCHOOL_HOLIDAY: "วันที่เลือกเป็นวันหยุดของโรงเรียน จึงไม่สามารถบันทึกข้อมูลได้",
    STUDENT_DENIED: "รายชื่อนักเรียนไม่ตรงกับห้องเรียนที่เลือก กรุณาเปิดหน้าใหม่แล้วลองอีกครั้ง",
    TODAY_ONLY: "ครูสามารถเช็คชื่อได้เฉพาะวันที่ปัจจุบันเท่านั้น",
  };

  return messages[message] ?? "บันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง";
}

function adminAttendanceErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const messages: Record<string, string> = {
    ATTENDANCE_RECORD_NOT_FOUND: "ไม่พบรายการเช็คชื่อที่ต้องการแก้ไข",
    INVALID_ADMIN_EDIT: "ข้อมูลเวลา/สถานะไม่ถูกต้อง หรือยังไม่ได้กรอกเหตุผล",
    INVALID_STUDENT_ATTENDANCE_EDIT: "ข้อมูลการมาเรียนไม่ถูกต้อง หรือยังไม่ได้กรอกเหตุผล",
  };

  return messages[message] ?? "บันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง";
}

async function setting(key: string, fallback: string) {
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT setting_value FROM system_settings WHERE setting_key = :key LIMIT 1`,
    { key },
  );
  return String(rows[0]?.setting_value ?? fallback);
}

async function isHoliday(date: string) {
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT day_type FROM school_calendar WHERE calendar_date=:date LIMIT 1`,
    { date },
  );
  if (rows[0]?.day_type === "school_day") return false;
  if (rows[0]?.day_type === "holiday") return true;
  return isWeekend(date);
}

export async function checkInTeacher(teacherId: number) {
  const now = bangkokNow();
  if (await isHoliday(now.date)) throw new Error("SCHOOL_HOLIDAY");
  const lateAfter = await setting("teacher_late_after", "08:30");
  const status = now.minutes > timeToMinutes(lateAfter) ? "สาย" : "มาปฏิบัติงาน";
  await db.execute(
    `INSERT INTO teacher_attendance (attendance_date, teacher_id, time_in, status)
     VALUES (:date, :teacherId, :time, :status)
     ON DUPLICATE KEY UPDATE time_in = COALESCE(time_in, VALUES(time_in))`,
    { date: now.date, teacherId, time: now.time, status },
  );
  revalidatePath("/teacher");
}

export async function checkInTeacherFromForm() {
  const user = await requireRole(["admin", "teacher"]);
  await checkInTeacher(user.id);
}

export async function checkInTeacherAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  void formData;
  try {
    await checkInTeacherFromForm();
    return { ok: true, message: "บันทึกเวลาเข้าทำงานเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: actionErrorMessage(error) };
  }
}

export async function checkOutTeacherFromForm() {
  const user = await requireRole(["admin", "teacher"]);
  const now = bangkokNow();
  await db.execute(
    `UPDATE teacher_attendance
     SET time_out = COALESCE(time_out, :time)
     WHERE teacher_id = :teacherId AND attendance_date = :date AND time_in IS NOT NULL`,
    { time: now.time, teacherId: user.id, date: now.date },
  );
  revalidatePath("/teacher");
}

export async function checkOutTeacherAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  void formData;
  try {
    await checkOutTeacherFromForm();
    return { ok: true, message: "บันทึกเวลากลับเรียบร้อยแล้ว" };
  } catch {
    return { ok: false, message: "บันทึกเวลากลับไม่สำเร็จ กรุณาตรวจสอบว่ามีเวลาเข้าแล้วหรือไม่" };
  }
}

export async function saveHomeroomAttendance(input: StudentAttendanceInput[] | FormData) {
  const user = await requireRole(["admin", "teacher"]);
  const now = bangkokNow();
  const classroomId = input instanceof FormData
    ? Number(input.get("classroomId"))
    : Number(input[0]?.classroomId);
  const attendanceDate = input instanceof FormData
    ? String(input.get("attendanceDate") ?? now.date)
    : now.date;
  const editReason = input instanceof FormData
    ? String(input.get("editReason") ?? "").trim()
    : "";
  const rows: StudentAttendanceInput[] = input instanceof FormData
    ? Array.from(input.entries())
        .filter(([key]) => key.startsWith("status:"))
        .map(([key, value]) => ({
          studentId: Number(key.slice(7)),
          status: String(value) as AttendanceStatus,
        }))
    : input;

  if (!Number.isInteger(classroomId) || rows.length === 0) return;
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const [existing] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM student_attendance_sessions
       WHERE classroom_id = :classroomId AND attendance_date = :attendanceDate LIMIT 1`,
      { classroomId, attendanceDate },
    );

    if (user.role === "teacher") {
      if (attendanceDate !== now.date) throw new Error("TODAY_ONLY");
      if (await isHoliday(attendanceDate)) throw new Error("SCHOOL_HOLIDAY");
      const [access] = await connection.execute<RowDataPacket[]>(
        `SELECT 1 FROM classroom_advisors ca
         INNER JOIN classrooms c ON c.id = ca.classroom_id
         INNER JOIN academic_years ay ON ay.id = c.academic_year_id AND ay.is_active = TRUE
         WHERE ca.classroom_id = :classroomId AND ca.teacher_user_id = :userId LIMIT 1`,
        { classroomId, userId: user.id },
      );
      if (access.length === 0) throw new Error("CLASSROOM_DENIED");
      const cutoff = await setting("student_attendance_edit_cutoff", "12:00");
      if (existing.length > 0 && now.minutes >= timeToMinutes(cutoff)) {
        throw new Error("ATTENDANCE_LOCKED");
      }
    } else if (existing.length > 0 && !editReason) {
      throw new Error("EDIT_REASON_REQUIRED");
    }

    const ids = [...new Set(rows.map((row) => row.studentId))];
    const [members] = await connection.query<RowDataPacket[]>(
      `SELECT se.student_id FROM student_enrollments se
       INNER JOIN academic_years ay ON ay.id = se.academic_year_id AND ay.is_active = TRUE
       WHERE se.classroom_id = ? AND se.student_id IN (?) AND se.status = 'กำลังศึกษา'`,
      [classroomId, ids],
    );
    if (members.length !== ids.length) throw new Error("STUDENT_DENIED");

    const [terms] = await connection.query<ActiveTermRow[]>(
      `SELECT ay.id academic_year_id, t.id term_id FROM academic_years ay
       INNER JOIN terms t ON t.academic_year_id = ay.id
       WHERE ay.is_active = TRUE AND t.is_active = TRUE LIMIT 1`,
    );
    if (!terms[0]) throw new Error("ACTIVE_TERM_REQUIRED");

    await connection.execute(
      `INSERT INTO student_attendance_sessions
        (attendance_date, academic_year_id, term_id, classroom_id, homeroom_teacher_id,
         status, submitted_at, last_edited_by_user_id)
       VALUES (?, ?, ?, ?, ?, 'submitted', NOW(), ?)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), status = 'submitted',
        submitted_at = VALUES(submitted_at), last_edited_by_user_id = VALUES(last_edited_by_user_id)`,
      [attendanceDate, terms[0].academic_year_id, terms[0].term_id, classroomId, user.id, user.id],
    );
    const [sessionRows] = await connection.query<LastInsertIdRow[]>(
      `SELECT LAST_INSERT_ID() sessionId`,
    );
    const sessionId = sessionRows[0].sessionId;
    await connection.query(
      `INSERT INTO student_attendance_records
        (session_id, student_id, status, recorded_by_teacher_id) VALUES ?
       ON DUPLICATE KEY UPDATE status = VALUES(status),
        recorded_by_teacher_id = VALUES(recorded_by_teacher_id), updated_at = CURRENT_TIMESTAMP`,
      [rows.map((row) => [sessionId, row.studentId, row.status, user.id])],
    );
    await connection.query(
      `INSERT INTO student_attendance
        (attendance_date, student_id, status, recorded_by_teacher_id) VALUES ?
       ON DUPLICATE KEY UPDATE status = VALUES(status),
        recorded_by_teacher_id = VALUES(recorded_by_teacher_id), updated_at = CURRENT_TIMESTAMP`,
      [rows.map((row) => [attendanceDate, row.studentId, row.status, user.id])],
    );
    await connection.execute(
      `INSERT INTO audit_logs
        (actor_user_id, action, entity_table, entity_id, new_values, reason)
       VALUES (?, ?, 'student_attendance_sessions', ?, JSON_OBJECT('record_count', ?), ?)`,
      [user.id, existing.length ? "edit_homeroom_attendance" : "submit_homeroom_attendance",
       sessionId, rows.length, editReason || null],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
}

export async function saveHomeroomAttendanceAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await saveHomeroomAttendance(formData);
    return {
      ok: true,
      message: "บันทึกการเช็คชื่อเรียบร้อยแล้ว",
    };
  } catch (error) {
    return {
      ok: false,
      message: actionErrorMessage(error),
    };
  }
}

export async function verifyTeacherAttendanceFromForm(formData: FormData) {
  const user = await requireRole(["admin"]);
  const attendanceId = Number(formData.get("attendanceId"));
  if (!attendanceId) return;
  await db.execute(
    `UPDATE teacher_attendance SET is_verified = TRUE,
      verified_by_admin_id = :adminId, verified_at = NOW()
     WHERE id = :attendanceId`,
    { attendanceId, adminId: user.id },
  );
  revalidatePath("/admin");
}

export async function updateTeacherAttendanceAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const attendanceId = Number(formData.get("attendanceId"));
  const teacherId = Number(formData.get("teacherId"));
  const attendanceDate = normalizeDateInput(String(formData.get("attendanceDate") ?? ""));
  const status = String(formData.get("status") ?? "");
  const timeIn = String(formData.get("timeIn") ?? "") || null;
  const timeOut = String(formData.get("timeOut") ?? "") || null;
  const reason = String(formData.get("reason") ?? "").trim();
  const allowed: readonly string[] = TEACHER_ATTENDANCE_STATUSES;
  const validTime = (value: string | null) => !value || /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if ((!attendanceId && (!teacherId || !attendanceDate)) || !allowed.includes(status) || !validTime(timeIn) || !validTime(timeOut) || (timeIn && timeOut && timeOut < timeIn) || !reason) throw new Error("INVALID_ADMIN_EDIT");
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = attendanceId ? await connection.execute<RowDataPacket[]>(
      `SELECT status,time_in,time_out FROM teacher_attendance WHERE id=:id FOR UPDATE`, { id: attendanceId },
    ) : [[] as RowDataPacket[], []];
    let entityId = attendanceId;
    if (attendanceId) {
      await connection.execute(`UPDATE teacher_attendance SET status=:status,time_in=:timeIn,time_out=:timeOut,admin_note=:reason,is_verified=TRUE,verified_by_admin_id=:adminId,verified_at=NOW() WHERE id=:id`,{status,timeIn,timeOut,reason,adminId:admin.id,id:attendanceId});
    } else {
      const [result] = await connection.execute(`INSERT INTO teacher_attendance(attendance_date,teacher_id,time_in,time_out,status,is_verified,verified_by_admin_id,verified_at,admin_note) VALUES(:date,:teacherId,:timeIn,:timeOut,:status,TRUE,:adminId,NOW(),:reason) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id),time_in=VALUES(time_in),time_out=VALUES(time_out),status=VALUES(status),is_verified=TRUE,verified_by_admin_id=VALUES(verified_by_admin_id),verified_at=NOW(),admin_note=VALUES(admin_note)`,{date:attendanceDate,teacherId,timeIn,timeOut,status,adminId:admin.id,reason});
      entityId = "insertId" in result ? Number(result.insertId) : 0;
    }
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'edit_teacher_attendance','teacher_attendance',:id,
       JSON_OBJECT('status',:oldStatus,'time_in',:oldTimeIn,'time_out',:oldTimeOut),JSON_OBJECT('status',:status,'time_in',:timeIn,'time_out',:timeOut),:reason)`,
      { adminId: admin.id, id: entityId, oldStatus: rows[0]?.status ?? null, oldTimeIn: rows[0]?.time_in ?? null, oldTimeOut: rows[0]?.time_out ?? null, status, timeIn, timeOut, reason },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback(); throw error;
  } finally { connection.release(); }
  revalidatePath("/reports/staff"); revalidatePath(`/reports/staff/people/${teacherId}`); revalidatePath("/admin");
}

export async function updateTeacherAttendanceAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateTeacherAttendanceAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลเวลาปฏิบัติงานเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: adminAttendanceErrorMessage(error) };
  }
}

export async function updateStudentAttendanceRecordAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const recordId = Number(formData.get("recordId"));
  const status = String(formData.get("status") ?? "");
  const note = String(formData.get("note") ?? "").trim() || null;
  const reason = String(formData.get("reason") ?? "").trim();
  const allowed = ["มาเรียน", "สาย", "ลาป่วย", "ลากิจ", "ขาด"];
  if (!recordId || !allowed.includes(status) || !reason) throw new Error("INVALID_STUDENT_ATTENDANCE_EDIT");
  const connection = await db.getConnection();
  let studentId = 0;
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(`SELECT sar.student_id,sar.status,sar.note,DATE_FORMAT(sas.attendance_date,'%Y-%m-%d') attendance_date FROM student_attendance_records sar INNER JOIN student_attendance_sessions sas ON sas.id=sar.session_id WHERE sar.id=:recordId FOR UPDATE`,{recordId});
    if (!rows[0]) throw new Error("ATTENDANCE_RECORD_NOT_FOUND");
    studentId = Number(rows[0].student_id);
    await connection.execute(`UPDATE student_attendance_records SET status=:status,note=:note,recorded_by_teacher_id=:adminId WHERE id=:recordId`,{status,note,adminId:admin.id,recordId});
    await connection.execute(`INSERT INTO student_attendance(attendance_date,student_id,status,recorded_by_teacher_id) VALUES(:date,:studentId,:status,:adminId) ON DUPLICATE KEY UPDATE status=VALUES(status),recorded_by_teacher_id=VALUES(recorded_by_teacher_id),updated_at=CURRENT_TIMESTAMP`,{date:rows[0].attendance_date,studentId:rows[0].student_id,status,adminId:admin.id});
    await connection.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason) VALUES(:adminId,'edit_student_attendance_record','student_attendance_records',:recordId,JSON_OBJECT('status',:oldStatus,'note',:oldNote),JSON_OBJECT('status',:status,'note',:note),:reason)`,{adminId:admin.id,recordId,oldStatus:rows[0].status,oldNote:rows[0].note,status,note,reason});
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
  revalidatePath("/reports/attendance");
  revalidatePath(`/reports/attendance/students/${studentId}`);
}

export async function updateStudentAttendanceRecordAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStudentAttendanceRecordAdmin(formData);
    return { ok: true, message: "บันทึกการแก้ไขประวัติการมาเรียนเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: adminAttendanceErrorMessage(error) };
  }
}
