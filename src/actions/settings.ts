"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { normalizeDateInput } from "@/lib/school-time";

export async function updateAttendanceSettings(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const cutoff = String(formData.get("cutoff") ?? "");
  const lateAfter = String(formData.get("lateAfter") ?? "");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(cutoff) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(lateAfter)) throw new Error("INVALID_TIME");
  await db.execute(`INSERT INTO system_settings(setting_key,setting_value,updated_by_user_id) VALUES ('student_attendance_edit_cutoff',:cutoff,:adminId),('teacher_late_after',:lateAfter,:adminId) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value),updated_by_user_id=VALUES(updated_by_user_id)`,{cutoff,lateAfter,adminId:admin.id});
  await db.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,new_values) VALUES(:adminId,'update_attendance_settings','system_settings',JSON_OBJECT('cutoff',:cutoff,'late_after',:lateAfter))`,{adminId:admin.id,cutoff,lateAfter});
  revalidatePath("/admin/settings");
}

export async function saveSchoolCalendarDay(formData: FormData) {
  const admin=await requireRole(["admin"]); const date=normalizeDateInput(String(formData.get("date")??"")); const dayType=String(formData.get("dayType")??""); const title=String(formData.get("title")??"").trim();
  if(!date||!["school_day","holiday"].includes(dayType))throw new Error("INVALID_CALENDAR_DAY");
  await db.execute(`INSERT INTO school_calendar(calendar_date,day_type,title,created_by_user_id) VALUES(:date,:dayType,:title,:adminId) ON DUPLICATE KEY UPDATE day_type=VALUES(day_type),title=VALUES(title),created_by_user_id=VALUES(created_by_user_id)`,{date,dayType,title:title||null,adminId:admin.id});
  await db.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,new_values) VALUES(:adminId,'update_school_calendar','school_calendar',JSON_OBJECT('date',:date,'day_type',:dayType,'title',:title))`,{adminId:admin.id,date,dayType,title});
  revalidatePath("/admin/settings");
}

export async function createExecutiveAccount(formData: FormData) {
  const admin=await requireRole(["admin"]); const username=String(formData.get("username")??"").trim().toLowerCase(); const prefix=String(formData.get("prefix")??"").trim(); const firstname=String(formData.get("firstname")??"").trim(); const lastname=String(formData.get("lastname")??"").trim(); const password=String(formData.get("password")??"");
  if(!/^[a-z0-9._-]{3,50}$/.test(username)||!firstname||!lastname||password.length<8||password.length>128)throw new Error("INVALID_EXECUTIVE_ACCOUNT");
  const [result]=await db.execute(`INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(:username,:passwordHash,:prefix,:firstname,:lastname,'executive')`,{username,passwordHash:hashPassword(password),prefix:prefix||null,firstname,lastname});
  const id="insertId" in result?Number(result.insertId):null;
  await db.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values) VALUES(:adminId,'create_executive_account','users',:id,JSON_OBJECT('username',:username,'role','executive'))`,{adminId:admin.id,id,username});
  revalidatePath("/admin/settings");
}
