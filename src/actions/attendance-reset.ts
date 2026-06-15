"use server";

import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

export async function resetClassAttendance(formData: FormData) {
  const admin=await requireRole(["admin"]); const classroomId=Number(formData.get("classroomId")); const date=String(formData.get("date")??""); const reason=String(formData.get("reason")??"").trim();
  if(!classroomId||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!reason)throw new Error("INVALID_RESET");
  const connection=await db.getConnection();
  try{await connection.beginTransaction();const [sessions]=await connection.execute<RowDataPacket[]>(`SELECT id FROM student_attendance_sessions WHERE classroom_id=:classroomId AND attendance_date=:date FOR UPDATE`,{classroomId,date});const sessionId=Number(sessions[0]?.id);if(!sessionId)throw new Error("SESSION_NOT_FOUND");const [studentRows]=await connection.execute<RowDataPacket[]>(`SELECT student_id FROM student_attendance_records WHERE session_id=:sessionId`,{sessionId});const ids=studentRows.map(row=>Number(row.student_id));if(ids.length)await connection.query(`DELETE FROM student_attendance WHERE attendance_date=? AND student_id IN (?)`,[date,ids]);await connection.execute(`DELETE FROM student_attendance_records WHERE session_id=:sessionId`,{sessionId});await connection.execute(`DELETE FROM student_attendance_sessions WHERE id=:sessionId`,{sessionId});await connection.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,reason) VALUES(:adminId,'reset_class_attendance','student_attendance_sessions',:sessionId,JSON_OBJECT('classroom_id',:classroomId,'date',:date,'record_count',:count),:reason)`,{adminId:admin.id,sessionId,classroomId,date,count:ids.length,reason});await connection.commit();}catch(error){await connection.rollback();throw error;}finally{connection.release();}
  revalidatePath("/reports/attendance"); revalidatePath("/homeroom");
}

export async function resetTeacherAttendance(formData: FormData) {
  const admin=await requireRole(["admin"]); const attendanceId=Number(formData.get("attendanceId")); const reason=String(formData.get("reason")??"").trim();
  if(!attendanceId||!reason)throw new Error("INVALID_RESET");
  const connection=await db.getConnection();try{await connection.beginTransaction();const [rows]=await connection.execute<RowDataPacket[]>(`SELECT teacher_id,attendance_date,time_in,time_out,status FROM teacher_attendance WHERE id=:id FOR UPDATE`,{id:attendanceId});if(!rows[0])throw new Error("ATTENDANCE_NOT_FOUND");await connection.execute(`DELETE FROM teacher_attendance WHERE id=:id`,{id:attendanceId});await connection.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,reason) VALUES(:adminId,'reset_teacher_attendance','teacher_attendance',:id,JSON_OBJECT('teacher_id',:teacherId,'date',:date,'time_in',:timeIn,'time_out',:timeOut,'status',:status),:reason)`,{adminId:admin.id,id:attendanceId,teacherId:rows[0].teacher_id,date:rows[0].attendance_date,timeIn:rows[0].time_in,timeOut:rows[0].time_out,status:rows[0].status,reason});await connection.commit();}catch(error){await connection.rollback();throw error;}finally{connection.release();}
  revalidatePath("/reports/staff"); revalidatePath("/admin");
}
