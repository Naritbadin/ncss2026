"use server";

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { withTransaction } from "@/lib/db-transaction";
import { hashPassword } from "@/lib/password";
import {
  optionalText,
  requiredText,
} from "@/lib/form-validation";
import { normalizeDateInput } from "@/lib/school-time";

type SchoolIdRow = RowDataPacket & { id: number };

export async function updateSchoolProfile(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const schoolCode = optionalText(formData.get("schoolCode"), "SCHOOL_CODE", 20);
  const nameTh = requiredText(formData.get("nameTh"), "SCHOOL_NAME_TH", 200);
  const nameEn = optionalText(formData.get("nameEn"), "SCHOOL_NAME_EN", 200);

  await withTransaction(async (connection) => {
    const [rows] = await connection.execute<SchoolIdRow[]>(
      `SELECT id FROM schools ORDER BY id LIMIT 1 FOR UPDATE`,
    );
    let schoolId = Number(rows[0]?.id ?? 0);
    if (schoolId) {
      await connection.execute(
        `UPDATE schools
         SET school_code=:schoolCode,name_th=:nameTh,name_en=:nameEn
         WHERE id=:schoolId`,
        { nameEn, nameTh, schoolCode, schoolId },
      );
    } else {
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO schools(school_code,name_th,name_en)
         VALUES(:schoolCode,:nameTh,:nameEn)`,
        { nameEn, nameTh, schoolCode },
      );
      schoolId = result.insertId;
    }
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
       VALUES(:adminId,'update_school_profile','schools',:schoolId,
              JSON_OBJECT('school_code',:schoolCode,'name_th',:nameTh,'name_en',:nameEn))`,
      { adminId: admin.id, nameEn, nameTh, schoolCode, schoolId },
    );
  });

  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
}

export async function updateAttendanceSettings(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const cutoff = String(formData.get("cutoff") ?? "");
  const lateAfter = String(formData.get("lateAfter") ?? "");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(cutoff) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(lateAfter)) throw new Error("INVALID_TIME");
  await withTransaction(async (connection) => {
    await connection.execute(`INSERT INTO system_settings(setting_key,setting_value,updated_by_user_id) VALUES ('student_attendance_edit_cutoff',:cutoff,:adminId),('teacher_late_after',:lateAfter,:adminId) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value),updated_by_user_id=VALUES(updated_by_user_id)`,{cutoff,lateAfter,adminId:admin.id});
    await connection.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,new_values) VALUES(:adminId,'update_attendance_settings','system_settings',JSON_OBJECT('cutoff',:cutoff,'late_after',:lateAfter))`,{adminId:admin.id,cutoff,lateAfter});
  });
  revalidatePath("/admin/settings");
}

export async function saveSchoolCalendarDay(formData: FormData) {
  const actor=await requireRole(["admin","executive"]); const date=normalizeDateInput(String(formData.get("date")??"")); const dayType=String(formData.get("dayType")??""); const title=String(formData.get("title")??"").trim();
  if(!date||!["school_day","holiday"].includes(dayType)||title.length>180)throw new Error("INVALID_CALENDAR_DAY");
  await withTransaction(async (connection) => {
    await connection.execute(`INSERT INTO school_calendar(calendar_date,day_type,title,created_by_user_id) VALUES(:date,:dayType,:title,:actorId) ON DUPLICATE KEY UPDATE day_type=VALUES(day_type),title=VALUES(title),created_by_user_id=VALUES(created_by_user_id)`,{date,dayType,title:title||null,actorId:actor.id});
    await connection.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,new_values) VALUES(:actorId,'update_school_calendar','school_calendar',JSON_OBJECT('date',:date,'day_type',:dayType,'title',:title))`,{actorId:actor.id,date,dayType,title});
  });
  revalidatePath("/admin/settings");
  revalidatePath("/calendar");
}

export async function createExecutiveAccount(formData: FormData) {
  const admin=await requireRole(["admin"]); const username=String(formData.get("username")??"").trim().toLowerCase(); const prefix=String(formData.get("prefix")??"").trim(); const firstname=String(formData.get("firstname")??"").trim(); const lastname=String(formData.get("lastname")??"").trim(); const password=String(formData.get("password")??"");
  if(!/^[a-z0-9._-]{3,50}$/.test(username)||!firstname||firstname.length>100||!lastname||lastname.length>100||prefix.length>20||password.length<8||password.length>128)throw new Error("INVALID_EXECUTIVE_ACCOUNT");
  const passwordHash = hashPassword(password);
  await withTransaction(async (connection) => {
    const [result]=await connection.execute(`INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES(:username,:passwordHash,:prefix,:firstname,:lastname,'executive')`,{username,passwordHash,prefix:prefix||null,firstname,lastname});
    const id="insertId" in result?Number(result.insertId):null;
    await connection.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values) VALUES(:adminId,'create_executive_account','users',:id,JSON_OBJECT('username',:username,'role','executive'))`,{adminId:admin.id,id,username});
  });
  revalidatePath("/admin/settings");
}
