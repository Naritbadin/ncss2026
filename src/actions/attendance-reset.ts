"use server";

import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";

import type { ActionResult } from "@/actions/attendance";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { normalizeDateInput } from "@/lib/school-time";

function resetErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const messages: Record<string, string> = {
    ATTENDANCE_NOT_FOUND: "ไม่พบรายการลงเวลาที่ต้องการล้าง",
    INVALID_RESET: "กรุณาระบุข้อมูลให้ครบถ้วนและกรอกเหตุผลก่อนล้างข้อมูล",
    SESSION_NOT_FOUND: "ไม่พบรอบเช็คชื่อที่ต้องการล้าง",
  };

  return messages[message] ?? "ล้างข้อมูลไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง";
}

export async function resetClassAttendance(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const classroomId = Number(formData.get("classroomId"));
  const date = normalizeDateInput(String(formData.get("date") ?? ""));
  const reason = String(formData.get("reason") ?? "").trim();
  if (!classroomId || !date || !reason) throw new Error("INVALID_RESET");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [sessions] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM student_attendance_sessions
       WHERE classroom_id=:classroomId AND attendance_date=:date
       FOR UPDATE`,
      { classroomId, date },
    );
    const sessionId = Number(sessions[0]?.id);
    if (!sessionId) throw new Error("SESSION_NOT_FOUND");

    const [studentRows] = await connection.execute<RowDataPacket[]>(
      `SELECT student_id FROM student_attendance_records WHERE session_id=:sessionId`,
      { sessionId },
    );
    const ids = studentRows.map((row) => Number(row.student_id));
    if (ids.length) {
      await connection.query(
        `DELETE FROM student_attendance WHERE attendance_date=? AND student_id IN (?)`,
        [date, ids],
      );
    }
    await connection.execute(`DELETE FROM student_attendance_records WHERE session_id=:sessionId`, { sessionId });
    await connection.execute(`DELETE FROM student_attendance_sessions WHERE id=:sessionId`, { sessionId });
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,reason)
       VALUES(:adminId,'reset_class_attendance','student_attendance_sessions',:sessionId,
       JSON_OBJECT('classroom_id',:classroomId,'date',:date,'record_count',:count),:reason)`,
      { adminId: admin.id, classroomId, count: ids.length, date, reason, sessionId },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  revalidatePath("/reports/attendance");
  revalidatePath("/homeroom");
}

export async function resetClassAttendanceAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await resetClassAttendance(formData);
    return { ok: true, message: "ล้างรอบเช็คชื่อเรียบร้อยแล้ว ครูสามารถบันทึกใหม่ได้" };
  } catch (error) {
    return { ok: false, message: resetErrorMessage(error) };
  }
}

export async function resetTeacherAttendance(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const attendanceId = Number(formData.get("attendanceId"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (!attendanceId || !reason) throw new Error("INVALID_RESET");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT teacher_id,attendance_date,time_in,time_out,status
       FROM teacher_attendance
       WHERE id=:id
       FOR UPDATE`,
      { id: attendanceId },
    );
    if (!rows[0]) throw new Error("ATTENDANCE_NOT_FOUND");
    await connection.execute(`DELETE FROM teacher_attendance WHERE id=:id`, { id: attendanceId });
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,reason)
       VALUES(:adminId,'reset_teacher_attendance','teacher_attendance',:id,
       JSON_OBJECT('teacher_id',:teacherId,'date',:date,'time_in',:timeIn,'time_out',:timeOut,'status',:status),:reason)`,
      {
        adminId: admin.id,
        date: rows[0].attendance_date,
        id: attendanceId,
        reason,
        status: rows[0].status,
        teacherId: rows[0].teacher_id,
        timeIn: rows[0].time_in,
        timeOut: rows[0].time_out,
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
  revalidatePath("/admin");
}

export async function resetTeacherAttendanceAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await resetTeacherAttendance(formData);
    return { ok: true, message: "ล้างรายการลงเวลาบุคลากรเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: resetErrorMessage(error) };
  }
}
