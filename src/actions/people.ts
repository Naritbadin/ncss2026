"use server";

import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

function text(value: FormDataEntryValue | null) {
  return String(value ?? "").trim();
}

function nullableText(value: FormDataEntryValue | null) {
  const result = text(value);
  return result || null;
}

function nullableNumber(value: FormDataEntryValue | null) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function nullableDate(value: FormDataEntryValue | null) {
  const result = text(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(result) ? result : null;
}

function legacyStudentStatus(statusCode: string | null) {
  if (statusCode === "graduated") return "จบการศึกษา";
  if (statusCode && statusCode !== "studying") return "จำหน่าย";
  return "กำลังศึกษา";
}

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

export async function updateStudentProfileDetailsAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = Number(formData.get("studentId"));
  const studentCode = text(formData.get("studentCode"));
  const citizenId = nullableText(formData.get("citizenId"));
  const prefixId = nullableNumber(formData.get("prefixId"));
  const prefix = text(formData.get("prefix"));
  const firstname = text(formData.get("firstname"));
  const lastname = text(formData.get("lastname"));
  const prefixEn = nullableText(formData.get("prefixEn"));
  const firstnameEn = nullableText(formData.get("firstnameEn"));
  const lastnameEn = nullableText(formData.get("lastnameEn"));
  const gender = nullableText(formData.get("gender"));
  const birthDate = nullableDate(formData.get("birthDate"));
  const bloodType = nullableText(formData.get("bloodType"));
  const currentStatusCode = nullableText(formData.get("currentStatusCode")) ?? "studying";
  const admissionDate = nullableDate(formData.get("admissionDate"));
  const admissionAcademicYearId = nullableNumber(formData.get("admissionAcademicYearId"));
  const previousSchoolName = nullableText(formData.get("previousSchoolName"));
  const graduationDate = nullableDate(formData.get("graduationDate"));
  const exitReason = nullableText(formData.get("exitReason"));
  const primaryPhoneNumber = nullableText(formData.get("primaryPhoneNumber"));
  const lineId = nullableText(formData.get("lineId"));
  const reason = text(formData.get("reason"));

  if (!id || !studentCode || !prefix || !firstname || !lastname || !reason) {
    throw new Error("INVALID_STUDENT_PROFILE_DETAILS");
  }
  if (gender && !["M", "F"].includes(gender)) throw new Error("INVALID_STUDENT_GENDER");

  const status = legacyStudentStatus(currentStatusCode);
  const newValues = {
    admissionAcademicYearId,
    admissionDate,
    birthDate,
    bloodType,
    citizenId,
    currentStatusCode,
    exitReason,
    firstname,
    firstnameEn,
    gender,
    graduationDate,
    lastname,
    lastnameEn,
    lineId,
    prefix,
    prefixEn,
    prefixId,
    previousSchoolName,
    primaryPhoneNumber,
    status,
    studentCode,
  };

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT student_code,citizen_id,prefix,firstname,lastname,prefix_en,firstname_en,lastname_en,
              gender,DATE_FORMAT(birth_date,'%Y-%m-%d') birth_date,blood_type,status,prefix_id,
              current_status_code,DATE_FORMAT(admission_date,'%Y-%m-%d') admission_date,
              admission_academic_year_id,previous_school_name,DATE_FORMAT(graduation_date,'%Y-%m-%d') graduation_date,
              exit_reason,primary_phone_number,line_id
       FROM students
       WHERE id=:id AND deleted_at IS NULL
       FOR UPDATE`,
      { id },
    );
    if (!rows[0]) throw new Error("STUDENT_NOT_FOUND");

    await connection.execute(
      `UPDATE students
       SET student_code=:studentCode,citizen_id=:citizenId,prefix_id=:prefixId,prefix=:prefix,
           firstname=:firstname,lastname=:lastname,prefix_en=:prefixEn,firstname_en=:firstnameEn,
           lastname_en=:lastnameEn,gender=:gender,birth_date=:birthDate,blood_type=:bloodType,
           status=:status,current_status_code=:currentStatusCode,admission_date=:admissionDate,
           admission_academic_year_id=:admissionAcademicYearId,previous_school_name=:previousSchoolName,
           graduation_date=:graduationDate,exit_reason=:exitReason,
           primary_phone_number=:primaryPhoneNumber,line_id=:lineId
       WHERE id=:id`,
      {
        admissionAcademicYearId,
        admissionDate,
        birthDate,
        bloodType,
        citizenId,
        currentStatusCode,
        exitReason,
        firstname,
        firstnameEn,
        gender,
        graduationDate,
        id,
        lastname,
        lastnameEn,
        lineId,
        prefix,
        prefixEn,
        prefixId,
        previousSchoolName,
        primaryPhoneNumber,
        status,
        studentCode,
      },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'edit_student_profile_details','students',:id,:oldValues,:newValues,:reason)`,
      { adminId: admin.id, id, oldValues: JSON.stringify(rows[0]), newValues: JSON.stringify(newValues), reason },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/people");
  revalidatePath(`/people/students/${id}`);
  revalidatePath("/reports/attendance");
  revalidatePath(`/reports/attendance/students/${id}`);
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
