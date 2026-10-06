"use server";

import { revalidatePath } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { removeActiveYearAdvisorsAndPromote } from "@/lib/classroom-advisor-integrity";
import {
  optionalCitizenId,
  optionalDate as validatedOptionalDate,
  optionalPositiveInteger,
  optionalText as validatedOptionalText,
  requiredPositiveInteger,
  requiredText as validatedRequiredText,
} from "@/lib/form-validation";
import { hashPassword } from "@/lib/password";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";
import { closeActiveStudentEnrollment, reopenStudentEnrollment } from "@/lib/student-lifecycle-enrollment";
import { assertStaffAccessChangeKeepsAdmin, type StaffSystemRole } from "@/lib/staff-role";

function nullableText(value: FormDataEntryValue | null, field = "TEXT", maxLength = 255) {
  return validatedOptionalText(value, field, maxLength);
}

function requiredNumber(value: FormDataEntryValue | null, field: string) {
  return requiredPositiveInteger(value, field);
}

function nullableNumber(value: FormDataEntryValue | null, field = "REFERENCE_ID") {
  return optionalPositiveInteger(value, field);
}

function nullableDate(value: FormDataEntryValue | null, field = "DATE") {
  return validatedOptionalDate(value, field);
}

function legacyStudentStatus(statusCode: string) {
  if (statusCode === "graduated") return "จบการศึกษา";
  if (statusCode !== "studying") return "จำหน่าย";
  return "กำลังศึกษา";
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

async function activeYearId(connection: Awaited<ReturnType<typeof db.getConnection>>) {
  const [years] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1`,
  );
  const id = Number(years[0]?.id);
  if (!id) throw new Error("ACTIVE_YEAR_REQUIRED");
  return id;
}

export async function admitStudentAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const studentCode = validatedRequiredText(formData.get("studentCode"), "STUDENT_CODE", 15);
  const citizenId = optionalCitizenId(formData.get("citizenId"), "STUDENT_CITIZEN_ID");
  const prefixId = requiredNumber(formData.get("prefixId"), "PREFIX");
  const firstname = validatedRequiredText(formData.get("firstname"), "STUDENT_FIRSTNAME", 100);
  const lastname = validatedRequiredText(formData.get("lastname"), "STUDENT_LASTNAME", 100);
  const classroomId = requiredNumber(formData.get("classroomId"), "CLASSROOM");
  const studentNumber = requiredNumber(formData.get("studentNumber"), "STUDENT_NUMBER");
  const admissionDate = nullableDate(formData.get("admissionDate"), "STUDENT_ADMISSION_DATE");
  const reason = validatedRequiredText(formData.get("reason"), "REASON", 255);

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const yearId = await activeYearId(connection);
    const prefix = await lookupName(connection, "ref_prefixes", prefixId);
    const [classrooms] = await connection.execute<RowDataPacket[]>(
      `SELECT id,class_level,room FROM classrooms WHERE id=:classroomId AND academic_year_id=:yearId LIMIT 1`,
      { classroomId, yearId },
    );
    const classroom = classrooms[0];
    if (!classroom) throw new Error("CLASSROOM_NOT_FOUND");

    const [duplicates] = await connection.execute<RowDataPacket[]>(
      `SELECT student_id FROM student_enrollments
       WHERE classroom_id=:classroomId AND student_number=:studentNumber
         AND status='กำลังศึกษา'
       LIMIT 1`,
      { classroomId, studentNumber },
    );
    if (duplicates[0]) throw new Error("DUPLICATE_STUDENT_NUMBER");

    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO students
        (student_code,citizen_id,prefix_id,prefix,firstname,lastname,class_level,room,advisor_id,
         status,current_status_code,admission_date,admission_academic_year_id)
       VALUES
        (:studentCode,:citizenId,:prefixId,:prefix,:firstname,:lastname,:classLevel,:room,:advisorId,
         'กำลังศึกษา','studying',:admissionDate,:yearId)`,
      {
        admissionDate,
        advisorId: admin.id,
        citizenId,
        classLevel: classroom.class_level,
        firstname,
        lastname,
        prefix,
        prefixId,
        room: classroom.room,
        studentCode,
        yearId,
      },
    );
    const studentId = Number(result.insertId);

    await connection.execute(
      `INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status,enrolled_at)
       VALUES(:yearId,:studentId,:classroomId,:studentNumber,'กำลังศึกษา',COALESCE(:admissionDate,${BANGKOK_DATE_SQL}))`,
      { admissionDate, classroomId, studentId, studentNumber, yearId },
    );
    await connection.execute(
      `INSERT INTO student_status_history
         (student_id,academic_year_id,old_status_code,new_status_code,changed_on,reason,actor_user_id)
       VALUES
         (:studentId,:yearId,NULL,'studying',COALESCE(:admissionDate,${BANGKOK_DATE_SQL}),:reason,:adminId)`,
      { adminId: admin.id, admissionDate, reason, studentId, yearId },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values,reason)
       VALUES(:adminId,'admit_student','students',:studentId,:newValues,:reason)`,
      {
        adminId: admin.id,
        newValues: JSON.stringify({ classroomId, studentCode, studentNumber, yearId }),
        reason,
        studentId,
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  // The registry form refreshes uncached data after receiving the saved result.
}

export async function updateStudentLifecycleAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const studentId = requiredNumber(formData.get("studentId"), "STUDENT");
  const statusCode = validatedRequiredText(formData.get("statusCode"), "STUDENT_STATUS", 40);
  const classroomId = optionalPositiveInteger(formData.get("classroomId"), "CLASSROOM_ID");
  const studentNumber = optionalPositiveInteger(formData.get("studentNumber"), "STUDENT_NUMBER");
  const exitReason = nullableText(formData.get("exitReason"), "STUDENT_EXIT_REASON", 255);
  const graduationDate = nullableDate(formData.get("graduationDate"), "STUDENT_GRADUATION_DATE");
  const reason = validatedRequiredText(formData.get("reason"), "REASON", 255);
  if (!["studying", "transferred", "dropped_out", "suspended", "graduated"].includes(statusCode) || !reason) {
    throw new Error("INVALID_STUDENT_LIFECYCLE");
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT id,student_code,current_status_code,status,class_level,room,exit_reason,
              DATE_FORMAT(graduation_date,'%Y-%m-%d') graduation_date
       FROM students
       WHERE id=:studentId AND deleted_at IS NULL
       FOR UPDATE`,
      { studentId },
    );
    if (!rows[0]) throw new Error("STUDENT_NOT_FOUND");

    const yearId = await activeYearId(connection);
    const previousStatusCode = String(rows[0].current_status_code ?? "studying");
    const [activeEnrollments] = await connection.execute<RowDataPacket[]>(
      `SELECT id,status FROM student_enrollments
       WHERE student_id=:studentId AND academic_year_id=:yearId
       LIMIT 1 FOR UPDATE`,
      { studentId, yearId },
    );
    const needsReentry = statusCode === "studying"
      && (previousStatusCode !== "studying" || activeEnrollments[0]?.status !== "กำลังศึกษา");
    if (needsReentry && (!classroomId || !studentNumber)) {
      throw new Error("RETURN_CLASSROOM_AND_NUMBER_REQUIRED");
    }
    if (!needsReentry && statusCode === "studying" && (classroomId || studentNumber)) {
      throw new Error("STUDENT_ALREADY_STUDYING_USE_CLASSROOM_FORM");
    }
    const placement = needsReentry
      ? await reopenStudentEnrollment(connection, studentId, yearId, classroomId!, studentNumber!)
      : null;
    const status = legacyStudentStatus(statusCode);
    await connection.execute(
      `UPDATE students
       SET current_status_code=:statusCode,status=:status,exit_reason=:exitReason,
           graduation_date=:graduationDate
       WHERE id=:studentId`,
      { exitReason, graduationDate, status, statusCode, studentId },
    );

    await connection.execute(
      `UPDATE student_accounts
       SET locked_at=CASE WHEN :isStudying=1 THEN NULL ELSE COALESCE(locked_at,NOW()) END,
           session_version=session_version+1
       WHERE student_id=:studentId`,
      { isStudying: statusCode === "studying" ? 1 : 0, studentId },
    );

    if (placement) {
      await connection.execute(
        `UPDATE students SET class_level=:classLevel,room=:room WHERE id=:studentId`,
        { classLevel: placement.classLevel, room: placement.room, studentId },
      );
    } else if (statusCode !== "studying") {
      await closeActiveStudentEnrollment(connection, studentId, statusCode, graduationDate);
      await connection.execute(`UPDATE students SET class_level='',room=0 WHERE id=:studentId`, { studentId });
    }

    if (previousStatusCode !== statusCode) {
      await connection.execute(
        `INSERT INTO student_status_history
           (student_id,academic_year_id,old_status_code,new_status_code,changed_on,reason,actor_user_id)
         VALUES(:studentId,:yearId,:previousStatusCode,:statusCode,
                COALESCE(:changedOn,${BANGKOK_DATE_SQL}),:reason,:adminId)`,
        {
          adminId: admin.id,
          changedOn: statusCode === "studying" ? null : graduationDate,
          previousStatusCode,
          reason,
          statusCode,
          studentId,
          yearId,
        },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'update_student_lifecycle','students',:studentId,:oldValues,:newValues,:reason)`,
      {
        adminId: admin.id,
        newValues: JSON.stringify({ classroomId: placement ? classroomId : null, exitReason, graduationDate, statusCode, studentNumber: placement ? studentNumber : null }),
        oldValues: JSON.stringify(rows[0]),
        reason,
        studentId,
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  // These pages read uncached database data. The lifecycle form refreshes only
  // after receiving this action's result, as the student profile workflow does.
}

export async function createStaffAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const username = validatedRequiredText(formData.get("username"), "USERNAME", 50).toLowerCase();
  const password = String(formData.get("password") ?? "");
  const prefixId = requiredNumber(formData.get("prefixId"), "PREFIX");
  const firstname = validatedRequiredText(formData.get("firstname"), "STAFF_FIRSTNAME", 100);
  const lastname = validatedRequiredText(formData.get("lastname"), "STAFF_LASTNAME", 100);
  const role = validatedRequiredText(formData.get("role"), "STAFF_ROLE", 20);
  const employeeCode = nullableText(formData.get("employeeCode"), "EMPLOYEE_CODE", 30);
  const positionId = requiredNumber(formData.get("positionId"), "POSITION");
  const primaryDepartmentId = nullableNumber(formData.get("primaryDepartmentId"), "DEPARTMENT_ID");
  const employmentType = nullableText(formData.get("employmentType"), "EMPLOYMENT_TYPE", 30) ?? "civil_servant";
  const hireDate = nullableDate(formData.get("hireDate"), "STAFF_HIRE_DATE");
  const trainingStartsOn = nullableDate(formData.get("trainingStartsOn"), "TRAINING_STARTS_ON");
  const trainingEndsOn = nullableDate(formData.get("trainingEndsOn"), "TRAINING_ENDS_ON");
  const reason = validatedRequiredText(formData.get("reason"), "REASON", 255);

  if (!/^[a-z0-9._-]{3,50}$/.test(username) || password.length < 8 || password.length > 128) {
    throw new Error("INVALID_STAFF_CREATE");
  }
  if (!["admin", "teacher", "executive", "trainee"].includes(role)) throw new Error("INVALID_STAFF_ROLE");
  if (!["civil_servant", "government_employee", "permanent_employee", "temporary_employee", "contractor", "other"].includes(employmentType)) {
    throw new Error("INVALID_EMPLOYMENT_TYPE");
  }
  if (role === "trainee" && (!trainingStartsOn || !trainingEndsOn || trainingStartsOn > trainingEndsOn)) {
    throw new Error("INVALID_TRAINING_DATES");
  }
  if (role === "trainee" && employmentType !== "temporary_employee") {
    throw new Error("TRAINEE_EMPLOYMENT_TYPE_REQUIRED");
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const prefix = await lookupName(connection, "ref_prefixes", prefixId);
    const positionName = await lookupName(connection, "staff_positions", positionId);
    const [positions] = await connection.execute<RowDataPacket[]>(
      `SELECT code FROM staff_positions WHERE id=:positionId AND is_active=TRUE LIMIT 1`,
      { positionId },
    );
    if ((role === "trainee") !== (String(positions[0]?.code ?? "") === "trainee")) {
      throw new Error("TRAINEE_POSITION_REQUIRED");
    }
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
       VALUES(:username,:passwordHash,:prefix,:firstname,:lastname,:role)`,
      { firstname, lastname, passwordHash: hashPassword(password), prefix, role, username },
    );
    const userId = Number(result.insertId);
    const [teacherResult] = await connection.execute<ResultSetHeader>(
      `INSERT INTO teachers
        (user_id,employee_code,prefix_id,prefix,firstname,lastname,position_id,position_name,
         primary_department_id,employment_type,employment_status,hire_date,training_starts_on,training_ends_on)
       VALUES
        (:userId,:employeeCode,:prefixId,:prefix,:firstname,:lastname,:positionId,:positionName,
         :primaryDepartmentId,:employmentType,'ปฏิบัติงาน',:hireDate,:trainingStartsOn,:trainingEndsOn)`,
      {
        employeeCode,
        employmentType,
        firstname,
        hireDate,
        lastname,
        positionId,
        positionName,
        prefix,
        prefixId,
        primaryDepartmentId,
        trainingEndsOn: role === "trainee" ? trainingEndsOn : null,
        trainingStartsOn: role === "trainee" ? trainingStartsOn : null,
        userId,
      },
    );
    const teacherId = Number(teacherResult.insertId);
    await connection.execute(
      `INSERT INTO staff_employment_history
         (teacher_id,old_status,new_status,position_id,department_id,effective_on,reason,actor_user_id)
       VALUES
         (:teacherId,NULL,'ปฏิบัติงาน',:positionId,:primaryDepartmentId,
          COALESCE(:hireDate,${BANGKOK_DATE_SQL}),:reason,:adminId)`,
      {
        adminId: admin.id,
        hireDate,
        positionId,
        primaryDepartmentId,
        reason,
        teacherId,
      },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values,reason)
       VALUES(:adminId,'create_staff','users',:userId,:newValues,:reason)`,
      {
        adminId: admin.id,
        newValues: JSON.stringify({ employeeCode, positionId, primaryDepartmentId, role, trainingEndsOn, trainingStartsOn, username }),
        reason,
        userId,
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/admin/lifecycle");
  revalidatePath("/admin/people");
  revalidatePath("/people");
  revalidatePath("/reports/staff");
}

export async function updateStaffLifecycleAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const userId = requiredNumber(formData.get("userId"), "USER");
  const employmentStatus = validatedRequiredText(formData.get("employmentStatus"), "EMPLOYMENT_STATUS", 40);
  const retireDate = nullableDate(formData.get("retireDate"), "STAFF_RETIRE_DATE");
  const reason = validatedRequiredText(formData.get("reason"), "REASON", 255);
  const statuses = ["ปฏิบัติงาน", "ย้ายออก", "ลาออก", "เกษียณ", "สิ้นสุดสัญญา"];
  if (!statuses.includes(employmentStatus) || !reason) throw new Error("INVALID_STAFF_LIFECYCLE");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT u.id,u.username,u.role,t.id teacher_id,t.position_id,t.primary_department_id,
              t.employment_status,DATE_FORMAT(t.retire_date,'%Y-%m-%d') retire_date
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       WHERE u.id=:userId AND u.deleted_at IS NULL
       FOR UPDATE`,
      { userId },
    );
    if (!rows[0]) throw new Error("STAFF_NOT_FOUND");

    await assertStaffAccessChangeKeepsAdmin(
      connection,
      String(rows[0].role) as StaffSystemRole,
      String(rows[0].role) as StaffSystemRole,
      String(rows[0].employment_status ?? "ปฏิบัติงาน"),
      employmentStatus,
    );

    await connection.execute(
      `UPDATE teachers SET employment_status=:employmentStatus,retire_date=:retireDate WHERE user_id=:userId`,
      { employmentStatus, retireDate, userId },
    );
    await connection.execute(
      `UPDATE users SET session_version=session_version+1 WHERE id=:userId`,
      { userId },
    );

    if (employmentStatus !== "ปฏิบัติงาน") {
      await removeActiveYearAdvisorsAndPromote(connection, userId);
    }

    const previousEmploymentStatus = String(rows[0].employment_status ?? "ปฏิบัติงาน");
    if (previousEmploymentStatus !== employmentStatus) {
      await connection.execute(
        `INSERT INTO staff_employment_history
           (teacher_id,old_status,new_status,position_id,department_id,effective_on,reason,actor_user_id)
         VALUES
           (:teacherId,:previousEmploymentStatus,:employmentStatus,:positionId,:departmentId,
            COALESCE(:retireDate,${BANGKOK_DATE_SQL}),:reason,:adminId)`,
        {
          adminId: admin.id,
          departmentId: rows[0].primary_department_id ?? null,
          employmentStatus,
          positionId: rows[0].position_id ?? null,
          previousEmploymentStatus,
          reason,
          retireDate,
          teacherId: rows[0].teacher_id,
        },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'update_staff_lifecycle','teachers',:userId,:oldValues,:newValues,:reason)`,
      {
        adminId: admin.id,
        newValues: JSON.stringify({ employmentStatus, retireDate }),
        oldValues: JSON.stringify(rows[0]),
        reason,
        userId,
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/admin/lifecycle");
  revalidatePath("/admin/people");
  revalidatePath("/people");
  revalidatePath(`/people/staff/${userId}`);
  revalidatePath("/homeroom");
  revalidatePath("/reports/staff");
}
