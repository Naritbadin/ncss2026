"use server";

import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";

import type { ActionResult } from "@/actions/attendance";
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

function requiredNumber(value: FormDataEntryValue | null) {
  const number = nullableNumber(value);
  if (!number) throw new Error("REQUIRED_NUMBER");
  return number;
}

function nullableDate(value: FormDataEntryValue | null) {
  const result = text(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(result) ? result : null;
}

async function lookupName(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  table: "ref_prefixes" | "staff_positions",
  id: number,
) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT name_th FROM ${table} WHERE id=:id AND is_active=TRUE LIMIT 1`,
    { id },
  );
  const name = rows[0]?.name_th ? String(rows[0].name_th) : "";
  if (!name) throw new Error("MASTER_DATA_NOT_FOUND");
  return name;
}

function legacyStudentStatus(statusCode: string | null) {
  if (statusCode === "graduated") return "จบการศึกษา";
  if (statusCode && statusCode !== "studying") return "จำหน่าย";
  return "กำลังศึกษา";
}

function peopleErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const messages: Record<string, string> = {
    ACTIVE_YEAR_REQUIRED: "ยังไม่มีปีการศึกษาที่ใช้งานอยู่ กรุณาตั้งค่าปีการศึกษาก่อน",
    CLASSROOM_NOT_FOUND: "ไม่พบห้องเรียนที่เลือกในปีการศึกษาปัจจุบัน",
    CLASSROOM_REQUIRED_FOR_STUDENT_NUMBER: "หากระบุเลขที่ ต้องเลือกห้องเรียนด้วย",
    DUPLICATE_STUDENT_NUMBER: "เลขที่นี้มีนักเรียนคนอื่นใช้แล้ว กรุณาตรวจสอบก่อนบันทึก",
    INACTIVE_STUDENT_CLASSROOM_DENIED: "นักเรียนที่ไม่ได้กำลังศึกษาไม่สามารถกำหนดห้องหรือเลขที่ได้",
    INVALID_ADVISOR_ASSIGNMENT: "กรุณาระบุครูและเหตุผลในการเปลี่ยนที่ปรึกษา",
    INVALID_OWN_PROFILE: "กรุณากรอกชื่อและนามสกุลให้ครบถ้วน",
    INVALID_STAFF_PROFILE_DETAILS: "ข้อมูลบุคลากรไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    INVALID_STAFF_ROLE: "สิทธิ์ผู้ใช้ไม่ถูกต้อง",
    INVALID_STAFF_STATUS: "สถานะบุคลากรไม่ถูกต้อง",
    INVALID_STUDENT_ENROLLMENT: "ข้อมูลการจัดห้องนักเรียนไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    INVALID_STUDENT_GENDER: "เพศที่เลือกไม่ถูกต้อง",
    INVALID_STUDENT_PROFILE: "ข้อมูลนักเรียนไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    INVALID_STUDENT_PROFILE_DETAILS: "ข้อมูลนักเรียนไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    INVALID_TEACHER_PROFILE: "ข้อมูลบุคลากรไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    MASTER_DATA_NOT_FOUND: "ไม่พบข้อมูลหลักที่เลือก กรุณาตรวจสอบข้อมูลหลัก",
    REQUIRED_NUMBER: "กรุณาเลือกข้อมูลจากรายการให้ถูกต้อง",
    STAFF_NOT_FOUND: "ไม่พบข้อมูลบุคลากรที่ต้องการแก้ไข",
    STUDENT_NOT_FOUND: "ไม่พบข้อมูลนักเรียนที่ต้องการแก้ไข",
    STUDENT_NUMBER_REQUIRED: "กรุณาระบุเลขที่นักเรียนเมื่อเลือกห้องเรียน",
    TEACHER_NOT_FOUND: "ไม่พบข้อมูลบุคลากรที่ต้องการแก้ไข",
    USER_NOT_FOUND: "ไม่พบบัญชีผู้ใช้",
  };

  return messages[message] ?? "บันทึกข้อมูลไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง";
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
  const prefixId = requiredNumber(formData.get("prefixId"));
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

  if (!id || !studentCode || !firstname || !lastname || !reason) {
    throw new Error("INVALID_STUDENT_PROFILE_DETAILS");
  }
  if (gender && !["M", "F"].includes(gender)) throw new Error("INVALID_STUDENT_GENDER");

  const status = legacyStudentStatus(currentStatusCode);

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const prefix = await lookupName(connection, "ref_prefixes", prefixId);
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
    if (currentStatusCode !== "studying") {
      await connection.execute(
        `DELETE se FROM student_enrollments se
         INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
         WHERE se.student_id=:id`,
        { id },
      );
      await connection.execute(`UPDATE students SET class_level='',room=0 WHERE id=:id`, { id });
    }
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
  revalidatePath("/admin/people");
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

export async function updateOwnStaffProfile(formData: FormData) {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const prefixId = requiredNumber(formData.get("prefixId"));
  const firstname = text(formData.get("firstname"));
  const lastname = text(formData.get("lastname"));
  const citizenId = nullableText(formData.get("citizenId"));
  const teacherLicenseNo = nullableText(formData.get("teacherLicenseNo"));
  const phoneNumber = nullableText(formData.get("phoneNumber"));
  const email = nullableText(formData.get("email"));
  const lineId = nullableText(formData.get("lineId"));

  if (!firstname || !lastname) throw new Error("INVALID_OWN_PROFILE");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const prefix = await lookupName(connection, "ref_prefixes", prefixId);
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT u.prefix,u.firstname,u.lastname,
              t.id teacher_id,t.citizen_id,t.prefix_id,t.teacher_license_no,t.phone_number,t.email,t.line_id
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       WHERE u.id=:userId AND u.deleted_at IS NULL
       FOR UPDATE`,
      { userId: user.id },
    );
    if (!rows[0]) throw new Error("USER_NOT_FOUND");

    await connection.execute(
      `UPDATE users SET prefix=:prefix,firstname=:firstname,lastname=:lastname WHERE id=:userId`,
      { firstname, lastname, prefix, userId: user.id },
    );

    if (rows[0].teacher_id) {
      await connection.execute(
        `UPDATE teachers
         SET citizen_id=:citizenId,prefix_id=:prefixId,prefix=:prefix,firstname=:firstname,lastname=:lastname,
             teacher_license_no=:teacherLicenseNo,phone_number=:phoneNumber,email=:email,line_id=:lineId
         WHERE user_id=:userId`,
        { citizenId, email, firstname, lastname, lineId, phoneNumber, prefix, prefixId, teacherLicenseNo, userId: user.id },
      );
    } else {
      await connection.execute(
        `INSERT INTO teachers(user_id,citizen_id,prefix_id,prefix,firstname,lastname,teacher_license_no,phone_number,email,line_id)
         VALUES(:userId,:citizenId,:prefixId,:prefix,:firstname,:lastname,:teacherLicenseNo,:phoneNumber,:email,:lineId)`,
        { citizenId, email, firstname, lastname, lineId, phoneNumber, prefix, prefixId, teacherLicenseNo, userId: user.id },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:userId,'edit_own_staff_profile','teachers',:userId,:oldValues,:newValues,'self-service')`,
      {
        userId: user.id,
        oldValues: JSON.stringify(rows[0]),
        newValues: JSON.stringify({ citizenId, email, firstname, lastname, lineId, phoneNumber, prefix, prefixId, teacherLicenseNo }),
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/account/profile");
  revalidatePath("/people");
  revalidatePath(`/people/staff/${user.id}`);
}

export async function updateStaffProfileDetailsAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const userId = Number(formData.get("userId"));
  const teacherId = nullableNumber(formData.get("teacherId"));
  const username = text(formData.get("username"));
  const role = text(formData.get("role"));
  const employeeCode = nullableText(formData.get("employeeCode"));
  const citizenId = nullableText(formData.get("citizenId"));
  const prefixId = requiredNumber(formData.get("prefixId"));
  const firstname = text(formData.get("firstname"));
  const lastname = text(formData.get("lastname"));
  const positionId = requiredNumber(formData.get("positionId"));
  const primaryDepartmentId = nullableNumber(formData.get("primaryDepartmentId"));
  const employmentType = nullableText(formData.get("employmentType"));
  const employmentStatus = text(formData.get("employmentStatus"));
  const hireDate = nullableDate(formData.get("hireDate"));
  const retireDate = nullableDate(formData.get("retireDate"));
  const teacherLicenseNo = nullableText(formData.get("teacherLicenseNo"));
  const phoneNumber = nullableText(formData.get("phoneNumber"));
  const email = nullableText(formData.get("email"));
  const lineId = nullableText(formData.get("lineId"));
  const reason = text(formData.get("reason"));

  const roles = ["admin", "teacher", "executive"];
  const statuses = ["ปฏิบัติงาน", "ย้ายออก", "ลาออก", "เกษียณ", "สิ้นสุดสัญญา"];
  const employmentTypes = ["civil_servant", "government_employee", "permanent_employee", "temporary_employee", "contractor", "other"];

  if (!userId || !username || !firstname || !lastname || !reason) {
    throw new Error("INVALID_STAFF_PROFILE_DETAILS");
  }
  if (!roles.includes(role)) throw new Error("INVALID_STAFF_ROLE");
  if (!statuses.includes(employmentStatus)) throw new Error("INVALID_STAFF_STATUS");
  if (employmentType && !employmentTypes.includes(employmentType)) throw new Error("INVALID_EMPLOYMENT_TYPE");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const prefix = await lookupName(connection, "ref_prefixes", prefixId);
    const positionName = await lookupName(connection, "staff_positions", positionId);
    const newValues = {
      citizenId,
      email,
      employeeCode,
      employmentStatus,
      employmentType,
      firstname,
      hireDate,
      lastname,
      lineId,
      phoneNumber,
      positionId,
      positionName,
      prefix,
      prefixId,
      primaryDepartmentId,
      retireDate,
      role,
      teacherLicenseNo,
      username,
    };
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT u.username,u.prefix,u.firstname,u.lastname,u.role,
              t.id AS teacher_id,t.employee_code,t.citizen_id,t.prefix_id,t.position_id,
              t.position_name,t.primary_department_id,t.employment_type,t.employment_status,
              DATE_FORMAT(t.hire_date,'%Y-%m-%d') hire_date,
              DATE_FORMAT(t.retire_date,'%Y-%m-%d') retire_date,
              t.teacher_license_no,t.phone_number,t.email,t.line_id
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       WHERE u.id=:userId AND u.deleted_at IS NULL
       FOR UPDATE`,
      { userId },
    );
    if (!rows[0]) throw new Error("STAFF_NOT_FOUND");

    await connection.execute(
      `UPDATE users
       SET username=:username,prefix=:prefix,firstname=:firstname,lastname=:lastname,role=:role
       WHERE id=:userId`,
      { firstname, lastname, prefix, role, userId, username },
    );

    if (teacherId || rows[0].teacher_id) {
      await connection.execute(
        `UPDATE teachers
         SET employee_code=:employeeCode,citizen_id=:citizenId,prefix_id=:prefixId,prefix=:prefix,
             firstname=:firstname,lastname=:lastname,position_id=:positionId,position_name=:positionName,
             primary_department_id=:primaryDepartmentId,employment_type=:employmentType,
             employment_status=:employmentStatus,hire_date=:hireDate,retire_date=:retireDate,
             teacher_license_no=:teacherLicenseNo,phone_number=:phoneNumber,email=:email,line_id=:lineId
         WHERE user_id=:userId`,
        {
          citizenId,
          email,
          employeeCode,
          employmentStatus,
          employmentType,
          firstname,
          hireDate,
          lastname,
          lineId,
          phoneNumber,
          positionId,
          positionName,
          prefix,
          prefixId,
          primaryDepartmentId,
          retireDate,
          teacherLicenseNo,
          userId,
        },
      );
    } else {
      await connection.execute(
        `INSERT INTO teachers
          (user_id,employee_code,citizen_id,prefix_id,prefix,firstname,lastname,position_id,position_name,
           primary_department_id,employment_type,employment_status,hire_date,retire_date,teacher_license_no,
           phone_number,email,line_id)
         VALUES
          (:userId,:employeeCode,:citizenId,:prefixId,:prefix,:firstname,:lastname,:positionId,:positionName,
           :primaryDepartmentId,:employmentType,:employmentStatus,:hireDate,:retireDate,:teacherLicenseNo,
           :phoneNumber,:email,:lineId)`,
        {
          citizenId,
          email,
          employeeCode,
          employmentStatus,
          employmentType,
          firstname,
          hireDate,
          lastname,
          lineId,
          phoneNumber,
          positionId,
          positionName,
          prefix,
          prefixId,
          primaryDepartmentId,
          retireDate,
          teacherLicenseNo,
          userId,
        },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'edit_staff_profile_details','teachers',:userId,:oldValues,:newValues,:reason)`,
      { adminId: admin.id, userId, oldValues: JSON.stringify(rows[0]), newValues: JSON.stringify(newValues), reason },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/people");
  revalidatePath(`/people/staff/${userId}`);
  revalidatePath("/reports/staff");
  revalidatePath(`/reports/staff/people/${userId}`);
}

export async function updateAdvisorAssignmentAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const teacherUserId = Number(formData.get("teacherUserId"));
  const classroomId = nullableNumber(formData.get("classroomId"));
  const reason = text(formData.get("reason"));

  if (!teacherUserId || !reason) throw new Error("INVALID_ADVISOR_ASSIGNMENT");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [activeYears] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1`,
    );
    const activeYearId = Number(activeYears[0]?.id);
    if (!activeYearId) throw new Error("ACTIVE_YEAR_REQUIRED");

    const [teachers] = await connection.execute<RowDataPacket[]>(
      `SELECT u.id,u.firstname,u.lastname,COALESCE(t.employment_status,'ปฏิบัติงาน') employment_status
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       WHERE u.id=:teacherUserId AND u.role IN ('teacher','admin','executive') AND u.deleted_at IS NULL
       FOR UPDATE`,
      { teacherUserId },
    );
    if (!teachers[0]) throw new Error("STAFF_NOT_FOUND");

    if (classroomId) {
      const [classrooms] = await connection.execute<RowDataPacket[]>(
        `SELECT id FROM classrooms WHERE id=:classroomId AND academic_year_id=:activeYearId LIMIT 1`,
        { activeYearId, classroomId },
      );
      if (!classrooms[0]) throw new Error("CLASSROOM_NOT_FOUND");
    }

    const [oldAssignments] = await connection.execute<RowDataPacket[]>(
      `SELECT ca.classroom_id,c.name classroom_name
       FROM classroom_advisors ca
       INNER JOIN classrooms c ON c.id=ca.classroom_id
       WHERE ca.teacher_user_id=:teacherUserId AND c.academic_year_id=:activeYearId`,
      { activeYearId, teacherUserId },
    );

    await connection.execute(
      `DELETE ca FROM classroom_advisors ca
       INNER JOIN classrooms c ON c.id=ca.classroom_id
       WHERE ca.teacher_user_id=:teacherUserId AND c.academic_year_id=:activeYearId`,
      { activeYearId, teacherUserId },
    );

    if (classroomId) {
      await connection.execute(
        `DELETE FROM classroom_advisors WHERE classroom_id=:classroomId AND is_primary=TRUE`,
        { classroomId },
      );
      await connection.execute(
        `INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary)
         VALUES(:classroomId,:teacherUserId,TRUE)`,
        { classroomId, teacherUserId },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'update_advisor_assignment','classroom_advisors',:teacherUserId,:oldValues,:newValues,:reason)`,
      {
        adminId: admin.id,
        teacherUserId,
        oldValues: JSON.stringify(oldAssignments),
        newValues: JSON.stringify({ activeYearId, classroomId }),
        reason,
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/people");
  revalidatePath(`/people/staff/${teacherUserId}`);
  revalidatePath("/admin/people");
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
}

export async function updateStudentEnrollmentAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const studentId = Number(formData.get("studentId"));
  const classroomId = nullableNumber(formData.get("classroomId"));
  const studentNumber = nullableNumber(formData.get("studentNumber"));
  const reason = text(formData.get("reason"));

  if (!studentId || !reason) throw new Error("INVALID_STUDENT_ENROLLMENT");
  if (classroomId && !studentNumber) throw new Error("STUDENT_NUMBER_REQUIRED");
  if (!classroomId && studentNumber) throw new Error("CLASSROOM_REQUIRED_FOR_STUDENT_NUMBER");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [activeYears] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1`,
    );
    const activeYearId = Number(activeYears[0]?.id);
    if (!activeYearId) throw new Error("ACTIVE_YEAR_REQUIRED");

    const [students] = await connection.execute<RowDataPacket[]>(
      `SELECT id,current_status_code,status FROM students WHERE id=:studentId AND deleted_at IS NULL FOR UPDATE`,
      { studentId },
    );
    if (!students[0]) throw new Error("STUDENT_NOT_FOUND");

    const isStudying = students[0].current_status_code === "studying"
      || (!students[0].current_status_code && students[0].status === "กำลังศึกษา");
    if (!isStudying && (classroomId || studentNumber)) throw new Error("INACTIVE_STUDENT_CLASSROOM_DENIED");

    const [oldRows] = await connection.execute<RowDataPacket[]>(
      `SELECT se.classroom_id,se.student_number,se.status,c.class_level,c.room
       FROM student_enrollments se
       LEFT JOIN classrooms c ON c.id=se.classroom_id
       WHERE se.student_id=:studentId AND se.academic_year_id=:activeYearId
       FOR UPDATE`,
      { activeYearId, studentId },
    );

    if (!classroomId) {
      await connection.execute(
        `DELETE FROM student_enrollments WHERE student_id=:studentId AND academic_year_id=:activeYearId`,
        { activeYearId, studentId },
      );
      await connection.execute(
        `UPDATE students SET class_level='',room=0 WHERE id=:studentId`,
        { studentId },
      );
    } else {
      const [classrooms] = await connection.execute<RowDataPacket[]>(
        `SELECT id,class_level,room FROM classrooms WHERE id=:classroomId AND academic_year_id=:activeYearId LIMIT 1`,
        { activeYearId, classroomId },
      );
      const classroom = classrooms[0];
      if (!classroom) throw new Error("CLASSROOM_NOT_FOUND");

      const [duplicates] = await connection.execute<RowDataPacket[]>(
        `SELECT student_id FROM student_enrollments
         WHERE classroom_id=:classroomId AND student_number=:studentNumber AND student_id<>:studentId
         LIMIT 1`,
        { classroomId, studentId, studentNumber },
      );
      if (duplicates[0]) throw new Error("DUPLICATE_STUDENT_NUMBER");

      await connection.execute(
        `INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status,enrolled_at)
         VALUES(:activeYearId,:studentId,:classroomId,:studentNumber,'กำลังศึกษา',CURDATE())
         ON DUPLICATE KEY UPDATE classroom_id=VALUES(classroom_id),
           student_number=VALUES(student_number),status=VALUES(status)`,
        { activeYearId, classroomId, studentId, studentNumber },
      );
      await connection.execute(
        `UPDATE students SET class_level=:classLevel,room=:room WHERE id=:studentId`,
        { classLevel: classroom.class_level, room: classroom.room, studentId },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'update_student_enrollment','student_enrollments',:studentId,:oldValues,:newValues,:reason)`,
      {
        adminId: admin.id,
        studentId,
        oldValues: JSON.stringify(oldRows[0] ?? null),
        newValues: JSON.stringify({ activeYearId, classroomId, studentNumber }),
        reason,
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/people");
  revalidatePath(`/people/students/${studentId}`);
  revalidatePath("/admin/people");
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
  revalidatePath(`/reports/attendance/students/${studentId}`);
}

export async function updateStudentProfileAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStudentProfileAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลนักเรียนเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateStudentProfileDetailsAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStudentProfileDetailsAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลพื้นฐานนักเรียนเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateTeacherProfileAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateTeacherProfileAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลบุคลากรเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateOwnStaffProfileAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateOwnStaffProfile(formData);
    return { ok: true, message: "บันทึกโปรไฟล์ของคุณเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateStaffProfileDetailsAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStaffProfileDetailsAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลบุคลากรเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateAdvisorAssignmentAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateAdvisorAssignmentAdmin(formData);
    return { ok: true, message: "บันทึกห้องที่ปรึกษาเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateStudentEnrollmentAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStudentEnrollmentAdmin(formData);
    return { ok: true, message: "บันทึกการจัดห้องนักเรียนเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}
