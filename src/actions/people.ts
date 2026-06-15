"use server";

import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

export async function updateStudentProfileAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = Number(formData.get("studentId"));
  const studentCode = String(formData.get("studentCode") ?? "").trim();
  const prefix = String(formData.get("prefix") ?? "").trim();
  const firstname = String(formData.get("firstname") ?? "").trim();
  const lastname = String(formData.get("lastname") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!id || !studentCode || !prefix || !firstname || !lastname || !reason) throw new Error("INVALID_STUDENT_PROFILE");
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(`SELECT student_code,prefix,firstname,lastname FROM students WHERE id=:id FOR UPDATE`,{id});
    if (!rows[0]) throw new Error("STUDENT_NOT_FOUND");
    await connection.execute(`UPDATE students SET student_code=:studentCode,prefix=:prefix,firstname=:firstname,lastname=:lastname WHERE id=:id`,{id,studentCode,prefix,firstname,lastname});
    await connection.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason) VALUES(:adminId,'edit_student_profile','students',:id,JSON_OBJECT('student_code',:oldCode,'prefix',:oldPrefix,'firstname',:oldFirstname,'lastname',:oldLastname),JSON_OBJECT('student_code',:studentCode,'prefix',:prefix,'firstname',:firstname,'lastname',:lastname),:reason)`,{adminId:admin.id,id,oldCode:rows[0].student_code,oldPrefix:rows[0].prefix,oldFirstname:rows[0].firstname,oldLastname:rows[0].lastname,studentCode,prefix,firstname,lastname,reason});
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
  revalidatePath("/admin/people"); revalidatePath("/reports/attendance"); revalidatePath(`/reports/attendance/students/${id}`);
}

export async function updateTeacherProfileAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const userId = Number(formData.get("userId"));
  const prefix = String(formData.get("prefix") ?? "").trim();
  const firstname = String(formData.get("firstname") ?? "").trim();
  const lastname = String(formData.get("lastname") ?? "").trim();
  const positionName = String(formData.get("positionName") ?? "").trim() || null;
  const phoneNumber = String(formData.get("phoneNumber") ?? "").trim() || null;
  const reason = String(formData.get("reason") ?? "").trim();
  if (!userId || !firstname || !lastname || !reason) throw new Error("INVALID_TEACHER_PROFILE");
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(`SELECT u.prefix,u.firstname,u.lastname,t.position_name,t.phone_number FROM users u LEFT JOIN teachers t ON t.user_id=u.id WHERE u.id=:userId FOR UPDATE`,{userId});
    if (!rows[0]) throw new Error("TEACHER_NOT_FOUND");
    await connection.execute(`UPDATE users SET prefix=:prefix,firstname=:firstname,lastname=:lastname WHERE id=:userId`,{prefix,firstname,lastname,userId});
    await connection.execute(`UPDATE teachers SET prefix=:prefix,firstname=:firstname,lastname=:lastname,position_name=:positionName,phone_number=:phoneNumber WHERE user_id=:userId`,{prefix,firstname,lastname,positionName,phoneNumber,userId});
    await connection.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason) VALUES(:adminId,'edit_teacher_profile','users',:userId,JSON_OBJECT('prefix',:oldPrefix,'firstname',:oldFirstname,'lastname',:oldLastname,'position_name',:oldPosition,'phone_number',:oldPhone),JSON_OBJECT('prefix',:prefix,'firstname',:firstname,'lastname',:lastname,'position_name',:positionName,'phone_number',:phoneNumber),:reason)`,{adminId:admin.id,userId,oldPrefix:rows[0].prefix,oldFirstname:rows[0].firstname,oldLastname:rows[0].lastname,oldPosition:rows[0].position_name,oldPhone:rows[0].phone_number,prefix,firstname,lastname,positionName,phoneNumber,reason});
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
  revalidatePath("/admin/people"); revalidatePath("/reports/staff"); revalidatePath(`/reports/staff/people/${userId}`);
}
