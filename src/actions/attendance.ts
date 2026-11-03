"use server";

import { homeroomClassroomQuery, homeroomRosterQuery } from "@/lib/homeroom-roster-query";

import { revalidatePath } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { TEACHER_ATTENDANCE_STATUSES } from "@/lib/attendance-status";
import { db } from "@/lib/db";
import {
  optionalDate,
  optionalPositiveInteger,
  optionalText,
  requiredPositiveInteger,
  requiredText,
} from "@/lib/form-validation";
import { bangkokNow, isWeekend, timeToMinutes } from "@/lib/school-time";
import {
  STAFF_SELF_CHECKOUT_START_TIME,
  staffAdminEarlyCheckoutDecision,
  staffSelfCheckoutDecision,
} from "@/lib/staff-checkout-policy";
import { hasTeacherPermissions } from "@/lib/staff-role";
import {
  hasValidStudentAttendanceNotes,
  isCompleteStudentAttendanceSubmission,
  STUDENT_ATTENDANCE_STATUSES,
  type StudentAttendanceStatus,
} from "@/lib/student-attendance";
import { teacherCheckInDecision } from "@/lib/teacher-attendance-state";

type StudentAttendanceInput = {
  note?: string | null;
  studentId: number;
  status: StudentAttendanceStatus;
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
    AUTHORIZED_LATE_NOTE_REQUIRED: "กรุณาระบุเหตุผลสั้น ๆ สำหรับนักเรียนที่ขออนุญาตเข้าสาย",
    CHECK_IN_REQUIRED: "ยังไม่พบเวลาเข้าทำงานของวันนี้ กรุณาบันทึกเวลาเข้าก่อนบันทึกเวลากลับ",
    CHECK_OUT_TOO_EARLY: `ลงเวลากลับได้ตั้งแต่ ${STAFF_SELF_CHECKOUT_START_TIME} น.`,
    INVALID_ATTENDANCE_PAYLOAD: "ข้อมูลการเช็กชื่อไม่ถูกต้อง กรุณาเปิดหน้ารายชื่อใหม่แล้วลองอีกครั้ง",
    ATTENDANCE_LOCKED: "เลยเวลาที่ครูสามารถแก้ไขการเช็คชื่อได้แล้ว กรุณาแจ้งผู้ดูแลระบบ",
    ATTENDANCE_FUTURE_DATE: "ไม่สามารถบันทึกการเช็คชื่อในวันที่ล่วงหน้าได้",
    ATTENDANCE_OUTSIDE_ACADEMIC_YEAR: "วันที่เลือกไม่อยู่ในช่วงปีการศึกษาของห้องนี้",
    ATTENDANCE_TERM_NOT_FOUND: "ไม่พบภาคเรียนที่ตรงกับวันที่เลือก กรุณาตรวจสอบปฏิทินการศึกษา",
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
    AUTHORIZED_LATE_NOTE_REQUIRED: "สถานะขออนุญาตเข้าสายต้องมีหมายเหตุสั้น ๆ",
    EARLY_CHECKOUT_NOT_ELIGIBLE: "ลงเวลากลับก่อนเวลาได้เฉพาะรายการของวันนี้ที่มีเวลาเข้าและยังไม่มีเวลาออก",
    EARLY_CHECKOUT_REASON_REQUIRED: "กรุณาระบุเหตุผลการลงเวลากลับก่อนเวลา",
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

async function recordTeacherCheckIn(teacherId: number) {
  const now = bangkokNow();
  if (await isHoliday(now.date)) throw new Error("SCHOOL_HOLIDAY");
  const lateAfter = await setting("teacher_late_after", "08:30");
  const status = now.minutes > timeToMinutes(lateAfter) ? "สาย" : "มาปฏิบัติงาน";
  const connection = await db.getConnection();
  let recorded = false;
  try {
    await connection.beginTransaction();
    await connection.execute(`SELECT id FROM users WHERE id=:teacherId FOR UPDATE`, { teacherId });
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT id,time_in,time_out,status,is_verified,admin_note
       FROM teacher_attendance
       WHERE attendance_date=:date AND teacher_id=:teacherId
       LIMIT 1 FOR UPDATE`,
      { date: now.date, teacherId },
    );
    const existing = rows[0];
    const decision = teacherCheckInDecision(
      existing
        ? { status: String(existing.status), timeIn: existing.time_in ? String(existing.time_in) : null }
        : null,
      status,
    );
    if (decision.kind !== "already-recorded") {
      let attendanceId: number;
      if (existing) {
        attendanceId = Number(existing.id);
        const [result] = await connection.execute<ResultSetHeader>(
          `UPDATE teacher_attendance
           SET time_in=:time,time_out=NULL,status=:status,is_verified=FALSE,
               verified_by_admin_id=NULL,verified_at=NULL,admin_note=NULL
           WHERE id=:attendanceId`,
          { attendanceId, status: decision.status, time: now.time },
        );
        if (result.affectedRows !== 1) throw new Error("ATTENDANCE_RECORD_NOT_FOUND");
      } else {
        const [result] = await connection.execute<ResultSetHeader>(
          `INSERT INTO teacher_attendance(attendance_date,teacher_id,time_in,status)
           VALUES(:date,:teacherId,:time,:status)`,
          { date: now.date, status: decision.status, teacherId, time: now.time },
        );
        attendanceId = Number(result.insertId);
      }
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values)
         VALUES(:teacherId,'teacher_check_in','teacher_attendance',:attendanceId,
          JSON_OBJECT('time_in',:oldTimeIn,'time_out',:oldTimeOut,'status',:oldStatus,
            'is_verified',:oldVerified,'admin_note',:oldAdminNote),
          JSON_OBJECT('date',:date,'time_in',:time,'status',:status,'is_verified',FALSE))`,
        {
          attendanceId,
          date: now.date,
          oldAdminNote: existing?.admin_note ?? null,
          oldStatus: existing?.status ?? null,
          oldTimeIn: existing?.time_in ?? null,
          oldTimeOut: existing?.time_out ?? null,
          oldVerified: existing ? Number(existing.is_verified) : null,
          status: decision.status,
          teacherId,
          time: now.time,
        },
      );
      recorded = true;
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  revalidatePath("/teacher");
  revalidatePath("/reports/staff");
  return recorded;
}

export async function checkInTeacherFromForm() {
  const user = await requireRole(["admin", "teacher", "trainee"]);
  return recordTeacherCheckIn(user.id);
}

export async function checkInTeacherAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  void formData;
  try {
    const recorded = await checkInTeacherFromForm();
    return {
      ok: true,
      message: recorded ? "บันทึกเวลาเข้าทำงานเรียบร้อยแล้ว" : "วันนี้มีเวลาเข้าทำงานอยู่แล้ว",
    };
  } catch (error) {
    return { ok: false, message: actionErrorMessage(error) };
  }
}

export async function checkOutTeacherFromForm() {
  const user = await requireRole(["admin", "teacher", "trainee"]);
  const now = bangkokNow();
  const holiday = await isHoliday(now.date);
  const connection = await db.getConnection();
  let recorded = false;
  try {
    await connection.beginTransaction();
    await connection.execute(`SELECT id FROM users WHERE id=:teacherId FOR UPDATE`, { teacherId: user.id });
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT id,time_in,time_out
       FROM teacher_attendance
       WHERE teacher_id=:teacherId AND attendance_date=:date
       LIMIT 1 FOR UPDATE`,
      { date: now.date, teacherId: user.id },
    );
    const existing = rows[0];
    const decision = staffSelfCheckoutDecision({
      isHoliday: holiday,
      minutes: now.minutes,
      timeIn: existing?.time_in ? String(existing.time_in) : null,
      timeOut: existing?.time_out ? String(existing.time_out) : null,
    });
    if (!decision.allowed && decision.reason !== "ALREADY_CHECKED_OUT") {
      throw new Error(decision.reason === "TOO_EARLY" ? "CHECK_OUT_TOO_EARLY" : decision.reason);
    }
    if (decision.allowed) {
      const [result] = await connection.execute<ResultSetHeader>(
        `UPDATE teacher_attendance SET time_out=:time WHERE id=:attendanceId`,
        { attendanceId: existing.id, time: now.time },
      );
      if (result.affectedRows !== 1) throw new Error("ATTENDANCE_RECORD_NOT_FOUND");
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values)
         VALUES(:teacherId,'teacher_check_out','teacher_attendance',:attendanceId,
          JSON_OBJECT('time_out',NULL),JSON_OBJECT('time_out',:time))`,
        { attendanceId: existing.id, teacherId: user.id, time: now.time },
      );
      recorded = true;
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  revalidatePath("/teacher");
  revalidatePath("/reports/staff");
  return recorded;
}

export async function checkOutTeacherAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  void formData;
  try {
    const recorded = await checkOutTeacherFromForm();
    return {
      ok: true,
      message: recorded ? "บันทึกเวลากลับเรียบร้อยแล้ว" : "วันนี้มีเวลากลับอยู่แล้ว",
    };
  } catch (error) {
    return { ok: false, message: actionErrorMessage(error) };
  }
}

export async function saveHomeroomAttendance(input: StudentAttendanceInput[] | FormData) {
  const user = await requireRole(["admin", "teacher", "trainee"]);
  const now = bangkokNow();
  const classroomId = input instanceof FormData
    ? Number(input.get("classroomId"))
    : Number(input[0]?.classroomId);
  const attendanceDate = input instanceof FormData
    ? optionalDate(input.get("attendanceDate") ?? now.date, "ATTENDANCE_DATE")
    : now.date;
  const editReason = input instanceof FormData
    ? optionalText(input.get("editReason"), "EDIT_REASON", 255) ?? ""
    : "";
  const rows: StudentAttendanceInput[] = input instanceof FormData
    ? Array.from(input.entries())
        .filter(([key]) => key.startsWith("status:"))
        .map(([key, value]) => {
          const studentId = Number(key.slice(7));
          return {
            note: optionalText(input.get(`note:${studentId}`), "ATTENDANCE_NOTE", 255),
            studentId,
            status: String(value) as StudentAttendanceStatus,
          };
        })
    : input;

  if (!Number.isInteger(classroomId) || classroomId <= 0 || !attendanceDate || rows.length === 0) {
    throw new Error("INVALID_ATTENDANCE_PAYLOAD");
  }
  if (attendanceDate > now.date) throw new Error("ATTENDANCE_FUTURE_DATE");
  if (!hasValidStudentAttendanceNotes(rows)) throw new Error("AUTHORIZED_LATE_NOTE_REQUIRED");
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const [classroomRows] = await connection.execute<RowDataPacket[]>(
      homeroomClassroomQuery(),
      { classroomId },
    );
    if (!classroomRows[0]) throw new Error("CLASSROOM_DENIED");
    const academicYearId = Number(classroomRows[0].academic_year_id);
    if (attendanceDate < String(classroomRows[0].starts_on) || attendanceDate > String(classroomRows[0].ends_on)) {
      throw new Error("ATTENDANCE_OUTSIDE_ACADEMIC_YEAR");
    }

    const [existing] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM student_attendance_sessions
       WHERE classroom_id = :classroomId AND attendance_date = :attendanceDate
       LIMIT 1 FOR UPDATE`,
      { classroomId, attendanceDate },
    );

    if (hasTeacherPermissions(user.role)) {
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

    const [members] = await connection.query<RowDataPacket[]>(
      homeroomRosterQuery() + " FOR UPDATE",
      { classroomId, attendanceDate, today: now.date },
    );
    if (!isCompleteStudentAttendanceSubmission(
      rows,
      members.map((row) => Number(row.student_id)),
    )) {
      throw new Error("STUDENT_DENIED");
    }

    const [terms] = await connection.query<ActiveTermRow[]>(
      `SELECT ay.id academic_year_id, t.id term_id FROM academic_years ay
       INNER JOIN terms t ON t.academic_year_id = ay.id
       WHERE ay.id = ? AND ? BETWEEN t.starts_on AND t.ends_on
       ORDER BY t.starts_on,t.term_no
       LIMIT 1 FOR UPDATE`,
      [academicYearId, attendanceDate],
    );
    if (!terms[0]) throw new Error("ATTENDANCE_TERM_NOT_FOUND");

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
    const numberByStudent = new Map(members.map((member) => [Number(member.student_id), member.student_number ?? null]));
    await connection.query(
      `INSERT INTO student_attendance_records
        (session_id, student_id, student_number_at_check, status, note, recorded_by_teacher_id) VALUES ?
       ON DUPLICATE KEY UPDATE status = VALUES(status),
        note = VALUES(note), recorded_by_teacher_id = VALUES(recorded_by_teacher_id),
        updated_at = CURRENT_TIMESTAMP`,
      [rows.map((row) => [sessionId, row.studentId, numberByStudent.get(row.studentId), row.status, row.note ?? null, user.id])],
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
  const admin = await requireRole(["admin"]);
  const attendanceId = requiredPositiveInteger(formData.get("attendanceId"), "ATTENDANCE_ID");
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT is_verified,verified_by_admin_id,verified_at
       FROM teacher_attendance WHERE id=:attendanceId FOR UPDATE`,
      { attendanceId },
    );
    if (!rows[0]) throw new Error("ATTENDANCE_RECORD_NOT_FOUND");
    if (Number(rows[0].is_verified) !== 1) {
      const [result] = await connection.execute<ResultSetHeader>(
        `UPDATE teacher_attendance SET is_verified=TRUE,
          verified_by_admin_id=:adminId,verified_at=NOW()
         WHERE id=:attendanceId`,
        { adminId: admin.id, attendanceId },
      );
      if (result.affectedRows !== 1) throw new Error("ATTENDANCE_RECORD_NOT_FOUND");
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values)
         VALUES(:adminId,'verify_teacher_attendance','teacher_attendance',:attendanceId,
          JSON_OBJECT('is_verified',:oldVerified,'verified_by_admin_id',:oldVerifier,'verified_at',:oldVerifiedAt),
          JSON_OBJECT('is_verified',TRUE,'verified_by_admin_id',:adminId))`,
        {
          adminId: admin.id,
          attendanceId,
          oldVerified: Number(rows[0].is_verified),
          oldVerifiedAt: rows[0].verified_at ?? null,
          oldVerifier: rows[0].verified_by_admin_id ?? null,
        },
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  revalidatePath("/admin");
  revalidatePath("/reports/staff");
}

export async function recordTeacherEarlyCheckoutAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const teacherId = requiredPositiveInteger(formData.get("teacherId"), "TEACHER_ID");
  const reason = optionalText(formData.get("reason"), "REASON", 255);
  if (!reason) throw new Error("EARLY_CHECKOUT_REASON_REQUIRED");

  const now = bangkokNow();
  const connection = await db.getConnection();
  let attendanceId = 0;
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT ta.id,ta.time_in,ta.time_out
       FROM teacher_attendance ta
       INNER JOIN users u ON u.id=ta.teacher_id AND u.deleted_at IS NULL
       WHERE ta.teacher_id=:teacherId AND ta.attendance_date=:date
       LIMIT 1 FOR UPDATE`,
      { date: now.date, teacherId },
    );
    const existing = rows[0];
    const decision = staffAdminEarlyCheckoutDecision({
      minutes: now.minutes,
      timeIn: existing?.time_in ? String(existing.time_in) : null,
      timeOut: existing?.time_out ? String(existing.time_out) : null,
    });
    if (!existing || !decision.allowed) throw new Error("EARLY_CHECKOUT_NOT_ELIGIBLE");

    attendanceId = Number(existing.id);
    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE teacher_attendance SET time_out=:time WHERE id=:attendanceId`,
      { attendanceId, time: now.time },
    );
    if (result.affectedRows !== 1) throw new Error("ATTENDANCE_RECORD_NOT_FOUND");
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'admin_early_teacher_check_out','teacher_attendance',:attendanceId,
        JSON_OBJECT('time_out',NULL),
        JSON_OBJECT('date',:date,'teacher_id',:teacherId,'time_out',:time),:reason)`,
      {
        adminId: admin.id,
        attendanceId,
        date: now.date,
        reason,
        teacherId,
        time: now.time,
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  revalidatePath("/admin");
  revalidatePath("/reports/staff");
  revalidatePath(`/reports/staff/people/${teacherId}`);
  return attendanceId;
}

export async function recordTeacherEarlyCheckoutAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await recordTeacherEarlyCheckoutAdmin(formData);
    return { ok: true, message: "บันทึกลงเวลากลับก่อนเวลาและเหตุผลเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: adminAttendanceErrorMessage(error) };
  }
}

export async function updateTeacherAttendanceAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const attendanceId = optionalPositiveInteger(formData.get("attendanceId"), "ATTENDANCE_ID");
  const teacherId = requiredPositiveInteger(formData.get("teacherId"), "TEACHER_ID");
  const attendanceDate = optionalDate(formData.get("attendanceDate"), "ATTENDANCE_DATE");
  const status = String(formData.get("status") ?? "");
  const timeIn = String(formData.get("timeIn") ?? "") || null;
  const timeOut = String(formData.get("timeOut") ?? "") || null;
  const reason = requiredText(formData.get("reason"), "REASON", 255);
  const allowed: readonly string[] = TEACHER_ATTENDANCE_STATUSES;
  const validTime = (value: string | null) => !value || /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (
    !attendanceDate
    || !allowed.includes(status)
    || !validTime(timeIn)
    || !validTime(timeOut)
    || (timeIn && timeOut && timeOut < timeIn)
  ) {
    throw new Error("INVALID_ADMIN_EDIT");
  }
  const connection = await db.getConnection();
  let actualTeacherId = teacherId;
  try {
    await connection.beginTransaction();
    const [staffRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM users WHERE id=:teacherId AND deleted_at IS NULL FOR UPDATE`,
      { teacherId },
    );
    if (!staffRows[0]) throw new Error("INVALID_ADMIN_EDIT");

    const [rows] = attendanceId
      ? await connection.execute<RowDataPacket[]>(
          `SELECT id,teacher_id,DATE_FORMAT(attendance_date,'%Y-%m-%d') attendance_date,
                  status,time_in,time_out,is_verified
           FROM teacher_attendance WHERE id=:id FOR UPDATE`,
          { id: attendanceId },
        )
      : await connection.execute<RowDataPacket[]>(
          `SELECT id,teacher_id,DATE_FORMAT(attendance_date,'%Y-%m-%d') attendance_date,
                  status,time_in,time_out,is_verified
           FROM teacher_attendance
           WHERE teacher_id=:teacherId AND attendance_date=:attendanceDate
           LIMIT 1 FOR UPDATE`,
          { attendanceDate, teacherId },
        );
    const existing = rows[0];
    if (attendanceId && !existing) throw new Error("ATTENDANCE_RECORD_NOT_FOUND");
    if (
      existing
      && (Number(existing.teacher_id) !== teacherId || String(existing.attendance_date) !== attendanceDate)
    ) {
      throw new Error("INVALID_ADMIN_EDIT");
    }

    let entityId = existing ? Number(existing.id) : 0;
    if (existing) {
      actualTeacherId = Number(existing.teacher_id);
      const [result] = await connection.execute<ResultSetHeader>(
        `UPDATE teacher_attendance
         SET status=:status,time_in=:timeIn,time_out=:timeOut,admin_note=:reason,
             is_verified=TRUE,verified_by_admin_id=:adminId,verified_at=NOW()
         WHERE id=:id`,
        { adminId: admin.id, id: entityId, reason, status, timeIn, timeOut },
      );
      if (result.affectedRows !== 1) throw new Error("ATTENDANCE_RECORD_NOT_FOUND");
    } else {
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO teacher_attendance
          (attendance_date,teacher_id,time_in,time_out,status,is_verified,
           verified_by_admin_id,verified_at,admin_note)
         VALUES(:date,:teacherId,:timeIn,:timeOut,:status,TRUE,:adminId,NOW(),:reason)`,
        { adminId: admin.id, date: attendanceDate, reason, status, teacherId, timeIn, timeOut },
      );
      entityId = Number(result.insertId);
    }
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,:action,'teacher_attendance',:id,
       JSON_OBJECT('status',:oldStatus,'time_in',:oldTimeIn,'time_out',:oldTimeOut,
         'is_verified',:oldVerified),
       JSON_OBJECT('date',:date,'teacher_id',:teacherId,'status',:status,
         'time_in',:timeIn,'time_out',:timeOut,'is_verified',TRUE),:reason)`,
      {
        action: existing ? "edit_teacher_attendance" : "create_teacher_attendance",
        adminId: admin.id,
        date: attendanceDate,
        id: entityId,
        oldStatus: existing?.status ?? null,
        oldTimeIn: existing?.time_in ?? null,
        oldTimeOut: existing?.time_out ?? null,
        oldVerified: existing ? Number(existing.is_verified) : null,
        reason,
        status,
        teacherId: actualTeacherId,
        timeIn,
        timeOut,
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  revalidatePath("/reports/staff");
  revalidatePath(`/reports/staff/people/${actualTeacherId}`);
  revalidatePath("/admin");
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
  const recordId = requiredPositiveInteger(formData.get("recordId"), "ATTENDANCE_RECORD_ID");
  const status = String(formData.get("status") ?? "");
  const note = optionalText(formData.get("note"), "ATTENDANCE_NOTE", 255);
  const reason = requiredText(formData.get("reason"), "REASON", 255);
  if (!STUDENT_ATTENDANCE_STATUSES.includes(status as StudentAttendanceStatus)) {
    throw new Error("INVALID_STUDENT_ATTENDANCE_EDIT");
  }
  if (!hasValidStudentAttendanceNotes([{ note, status, studentId: 0 }])) {
    throw new Error("AUTHORIZED_LATE_NOTE_REQUIRED");
  }
  const connection = await db.getConnection();
  let studentId = 0;
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(`SELECT sar.student_id,sar.status,sar.note FROM student_attendance_records sar WHERE sar.id=:recordId FOR UPDATE`,{recordId});
    if (!rows[0]) throw new Error("ATTENDANCE_RECORD_NOT_FOUND");
    studentId = Number(rows[0].student_id);
    await connection.execute(`UPDATE student_attendance_records SET status=:status,note=:note,recorded_by_teacher_id=:adminId WHERE id=:recordId`,{status,note,adminId:admin.id,recordId});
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
