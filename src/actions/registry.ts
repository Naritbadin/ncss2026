"use server";

import { revalidatePath } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { parseCsv, readCsvFormData } from "@/lib/csv";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { normalizeDateInput } from "@/lib/school-time";

function text(value: FormDataEntryValue | null) {
  return String(value ?? "").trim();
}

function nullableText(value: FormDataEntryValue | null) {
  const valueText = text(value);
  return valueText || null;
}

function requiredNumber(value: FormDataEntryValue | null, field: string) {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) throw new Error(`INVALID_${field}`);
  return number;
}

function nullableNumber(value: FormDataEntryValue | null) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function nullableDate(value: FormDataEntryValue | null) {
  const valueText = text(value);
  return normalizeDateInput(valueText);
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
  const studentCode = text(formData.get("studentCode"));
  const citizenId = nullableText(formData.get("citizenId"));
  const prefixId = requiredNumber(formData.get("prefixId"), "PREFIX");
  const firstname = text(formData.get("firstname"));
  const lastname = text(formData.get("lastname"));
  const classroomId = requiredNumber(formData.get("classroomId"), "CLASSROOM");
  const studentNumber = requiredNumber(formData.get("studentNumber"), "STUDENT_NUMBER");
  const admissionDate = nullableDate(formData.get("admissionDate"));
  const reason = text(formData.get("reason"));

  if (!studentCode || !firstname || !lastname || !reason) throw new Error("INVALID_STUDENT_ADMISSION");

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
       VALUES(:yearId,:studentId,:classroomId,:studentNumber,'กำลังศึกษา',COALESCE(:admissionDate,CURDATE()))`,
      { admissionDate, classroomId, studentId, studentNumber, yearId },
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

  revalidatePath("/admin/lifecycle");
  revalidatePath("/admin/people");
  revalidatePath("/people");
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
}

export async function updateStudentLifecycleAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const studentId = requiredNumber(formData.get("studentId"), "STUDENT");
  const statusCode = text(formData.get("statusCode"));
  const exitReason = nullableText(formData.get("exitReason"));
  const graduationDate = nullableDate(formData.get("graduationDate"));
  const reason = text(formData.get("reason"));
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

    const status = legacyStudentStatus(statusCode);
    await connection.execute(
      `UPDATE students
       SET current_status_code=:statusCode,status=:status,exit_reason=:exitReason,
           graduation_date=:graduationDate
       WHERE id=:studentId`,
      { exitReason, graduationDate, status, statusCode, studentId },
    );

    if (statusCode !== "studying") {
      const yearId = await activeYearId(connection);
      await connection.execute(
        `DELETE FROM student_enrollments WHERE student_id=:studentId AND academic_year_id=:yearId`,
        { studentId, yearId },
      );
      await connection.execute(`UPDATE students SET class_level='',room=0 WHERE id=:studentId`, { studentId });
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'update_student_lifecycle','students',:studentId,:oldValues,:newValues,:reason)`,
      {
        adminId: admin.id,
        newValues: JSON.stringify({ exitReason, graduationDate, statusCode }),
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

  revalidatePath("/admin/lifecycle");
  revalidatePath("/admin/people");
  revalidatePath("/people");
  revalidatePath(`/people/students/${studentId}`);
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
}

export async function createStaffAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const username = text(formData.get("username"));
  const password = String(formData.get("password") ?? "");
  const prefixId = requiredNumber(formData.get("prefixId"), "PREFIX");
  const firstname = text(formData.get("firstname"));
  const lastname = text(formData.get("lastname"));
  const role = text(formData.get("role"));
  const employeeCode = nullableText(formData.get("employeeCode"));
  const positionId = requiredNumber(formData.get("positionId"), "POSITION");
  const primaryDepartmentId = nullableNumber(formData.get("primaryDepartmentId"));
  const employmentType = nullableText(formData.get("employmentType")) ?? "civil_servant";
  const hireDate = nullableDate(formData.get("hireDate"));
  const reason = text(formData.get("reason"));

  if (!username || password.length < 8 || !firstname || !lastname || !reason) throw new Error("INVALID_STAFF_CREATE");
  if (!["admin", "teacher", "executive"].includes(role)) throw new Error("INVALID_STAFF_ROLE");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const prefix = await lookupName(connection, "ref_prefixes", prefixId);
    const positionName = await lookupName(connection, "staff_positions", positionId);
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
       VALUES(:username,:passwordHash,:prefix,:firstname,:lastname,:role)`,
      { firstname, lastname, passwordHash: hashPassword(password), prefix, role, username },
    );
    const userId = Number(result.insertId);
    await connection.execute(
      `INSERT INTO teachers
        (user_id,employee_code,prefix_id,prefix,firstname,lastname,position_id,position_name,
         primary_department_id,employment_type,employment_status,hire_date)
       VALUES
        (:userId,:employeeCode,:prefixId,:prefix,:firstname,:lastname,:positionId,:positionName,
         :primaryDepartmentId,:employmentType,'ปฏิบัติงาน',:hireDate)`,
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
        userId,
      },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values,reason)
       VALUES(:adminId,'create_staff','users',:userId,:newValues,:reason)`,
      {
        adminId: admin.id,
        newValues: JSON.stringify({ employeeCode, positionId, primaryDepartmentId, role, username }),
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
  const employmentStatus = text(formData.get("employmentStatus"));
  const retireDate = nullableDate(formData.get("retireDate"));
  const reason = text(formData.get("reason"));
  const statuses = ["ปฏิบัติงาน", "ย้ายออก", "ลาออก", "เกษียณ", "สิ้นสุดสัญญา"];
  if (!statuses.includes(employmentStatus) || !reason) throw new Error("INVALID_STAFF_LIFECYCLE");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT u.id,u.username,u.role,t.employment_status,DATE_FORMAT(t.retire_date,'%Y-%m-%d') retire_date
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       WHERE u.id=:userId AND u.deleted_at IS NULL
       FOR UPDATE`,
      { userId },
    );
    if (!rows[0]) throw new Error("STAFF_NOT_FOUND");

    await connection.execute(
      `UPDATE teachers SET employment_status=:employmentStatus,retire_date=:retireDate WHERE user_id=:userId`,
      { employmentStatus, retireDate, userId },
    );
    await connection.execute(
      `UPDATE users SET session_version=session_version+1 WHERE id=:userId`,
      { userId },
    );

    if (employmentStatus !== "ปฏิบัติงาน") {
      const yearId = await activeYearId(connection);
      await connection.execute(
        `DELETE ca FROM classroom_advisors ca
         INNER JOIN classrooms c ON c.id=ca.classroom_id
         WHERE ca.teacher_user_id=:userId AND c.academic_year_id=:yearId`,
        { userId, yearId },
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

export async function importStudentsCsvAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const csv = (await readCsvFormData(formData)).trim();
  const reason = text(formData.get("reason"));
  if (!csv || !reason) throw new Error("INVALID_IMPORT");

  const rows = parseCsv(csv);
  if (!rows.length) throw new Error("EMPTY_IMPORT");

  const connection = await db.getConnection();
  let imported = 0;
  try {
    await connection.beginTransaction();
    const yearId = await activeYearId(connection);
    for (const [index, row] of rows.entries()) {
      const studentCode = row.student_code;
      const prefix = row.prefix;
      const firstname = row.firstname;
      const lastname = row.lastname;
      const classroomName = row.classroom_name;
      const studentNumberText = row.student_number;
      const citizenId = row.citizen_id;
      const studentNumber = Number(studentNumberText);
      if (!studentCode || !prefix || !firstname || !lastname || !classroomName || !Number.isInteger(studentNumber)) {
        throw new Error(`INVALID_IMPORT_ROW_${index + 2}`);
      }
      const [classrooms] = await connection.execute<RowDataPacket[]>(
        `SELECT id,class_level,room FROM classrooms WHERE academic_year_id=:yearId AND name=:classroomName LIMIT 1`,
        { classroomName, yearId },
      );
      const classroom = classrooms[0];
      if (!classroom) throw new Error(`CLASSROOM_NOT_FOUND_${classroomName}`);

      const [existing] = await connection.execute<RowDataPacket[]>(
        `SELECT id FROM students WHERE student_code=:studentCode AND deleted_at IS NULL LIMIT 1 FOR UPDATE`,
        { studentCode },
      );
      let studentId = Number(existing[0]?.id);
      if (!studentId) {
        const [result] = await connection.execute<ResultSetHeader>(
          `INSERT INTO students(student_code,citizen_id,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code,admission_academic_year_id)
           VALUES(:studentCode,:citizenId,:prefix,:firstname,:lastname,:classLevel,:room,:advisorId,'กำลังศึกษา','studying',:yearId)`,
          {
            advisorId: admin.id,
            citizenId: citizenId || null,
            classLevel: classroom.class_level,
            firstname,
            lastname,
            prefix,
            room: classroom.room,
            studentCode,
            yearId,
          },
        );
        studentId = Number(result.insertId);
      }
      await connection.execute(
        `INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status,enrolled_at)
         VALUES(:yearId,:studentId,:classroomId,:studentNumber,'กำลังศึกษา',CURDATE())
         ON DUPLICATE KEY UPDATE classroom_id=VALUES(classroom_id),student_number=VALUES(student_number),status=VALUES(status),exited_at=NULL`,
        { classroomId: classroom.id, studentId, studentNumber, yearId },
      );
      await connection.execute(
        `UPDATE students SET class_level=:classLevel,room=:room,current_status_code='studying',status='กำลังศึกษา' WHERE id=:studentId`,
        { classLevel: classroom.class_level, room: classroom.room, studentId },
      );
      imported += 1;
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,new_values,reason)
       VALUES(:adminId,'import_students_csv','students',:newValues,:reason)`,
      { adminId: admin.id, newValues: JSON.stringify({ imported }), reason },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/admin/import-export");
  revalidatePath("/admin/people");
  revalidatePath("/people");
  revalidatePath("/homeroom");
}

async function getOrCreateStaffPosition(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  name: string,
  role: string,
) {
  await connection.execute(
    `INSERT IGNORE INTO staff_positions(name_th,position_group,sort_order)
     VALUES(:name,:positionGroup,100)`,
    { name, positionGroup: role === "executive" ? "executive" : "teacher" },
  );
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT id,name_th FROM staff_positions WHERE name_th=:name LIMIT 1`,
    { name },
  );
  if (!rows[0]) throw new Error("POSITION_NOT_FOUND");
  return { id: Number(rows[0].id), name: String(rows[0].name_th) };
}

async function getOrCreateStaffDepartment(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  name: string,
) {
  if (!name) return null;
  await connection.execute(
    `INSERT IGNORE INTO staff_departments(name_th,sort_order) VALUES(:name,100)`,
    { name },
  );
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM staff_departments WHERE name_th=:name LIMIT 1`,
    { name },
  );
  return rows[0] ? Number(rows[0].id) : null;
}

export async function importStaffCsvAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const csv = (await readCsvFormData(formData)).trim();
  const reason = text(formData.get("reason"));
  if (!csv || !reason) throw new Error("INVALID_IMPORT");

  const rows = parseCsv(csv);
  if (!rows.length) throw new Error("EMPTY_IMPORT");

  const connection = await db.getConnection();
  let imported = 0;
  let updated = 0;

  try {
    await connection.beginTransaction();
    for (const [index, row] of rows.entries()) {
      const employeeCode = row.employee_code || row.username;
      const username = row.username;
      const password = row.password || "";
      const role = row.role || "teacher";
      const prefix = row.prefix;
      const firstname = row.firstname;
      const lastname = row.lastname;
      const positionName = row.position_name || "ครู";
      const departmentName = row.department_name;
      const employmentType = row.employment_type || "civil_servant";
      const phoneNumber = row.phone_number || null;
      const email = row.email || null;

      if (!employeeCode || !username || !prefix || !firstname || !lastname || !["admin", "teacher", "executive"].includes(role)) {
        throw new Error(`INVALID_STAFF_IMPORT_ROW_${index + 2}`);
      }
      if (password && password.length < 8) throw new Error(`PASSWORD_TOO_SHORT_ROW_${index + 2}`);

      const [existingRows] = await connection.execute<RowDataPacket[]>(
        `SELECT u.id user_id,t.id teacher_id
         FROM users u
         LEFT JOIN teachers t ON t.user_id=u.id
         WHERE u.username=:username OR t.employee_code=:employeeCode
         FOR UPDATE`,
        { employeeCode, username },
      );
      const userIds = new Set(existingRows.map((item) => Number(item.user_id)).filter(Boolean));
      if (userIds.size > 1) throw new Error(`DUPLICATE_STAFF_IDENTIFIER_ROW_${index + 2}`);

      let userId = Number(existingRows[0]?.user_id);
      const position = await getOrCreateStaffPosition(connection, positionName, role);
      const departmentId = await getOrCreateStaffDepartment(connection, departmentName);

      if (!userId) {
        if (password.length < 8) throw new Error(`PASSWORD_REQUIRED_ROW_${index + 2}`);
        const [result] = await connection.execute<ResultSetHeader>(
          `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
           VALUES(:username,:passwordHash,:prefix,:firstname,:lastname,:role)`,
          { firstname, lastname, passwordHash: hashPassword(password), prefix, role, username },
        );
        userId = Number(result.insertId);
        imported += 1;
      } else {
        await connection.execute(
          password
            ? `UPDATE users SET username=:username,password_hash=:passwordHash,prefix=:prefix,firstname=:firstname,lastname=:lastname,role=:role,session_version=session_version+1 WHERE id=:userId`
            : `UPDATE users SET username=:username,prefix=:prefix,firstname=:firstname,lastname=:lastname,role=:role WHERE id=:userId`,
          password
            ? { firstname, lastname, passwordHash: hashPassword(password), prefix, role, userId, username }
            : { firstname, lastname, prefix, role, userId, username },
        );
        updated += 1;
      }

      await connection.execute(
        `INSERT INTO teachers
          (user_id,employee_code,prefix,firstname,lastname,position_id,position_name,
           primary_department_id,employment_type,employment_status,phone_number,email)
         VALUES
          (:userId,:employeeCode,:prefix,:firstname,:lastname,:positionId,:positionName,
           :departmentId,:employmentType,'ปฏิบัติงาน',:phoneNumber,:email)
         ON DUPLICATE KEY UPDATE
           employee_code=VALUES(employee_code),prefix=VALUES(prefix),firstname=VALUES(firstname),lastname=VALUES(lastname),
           position_id=VALUES(position_id),position_name=VALUES(position_name),primary_department_id=VALUES(primary_department_id),
           employment_type=VALUES(employment_type),phone_number=VALUES(phone_number),email=VALUES(email),deleted_at=NULL`,
        {
          departmentId,
          email,
          employeeCode,
          employmentType,
          firstname,
          lastname,
          phoneNumber,
          positionId: position.id,
          positionName: position.name,
          prefix,
          userId,
        },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,new_values,reason)
       VALUES(:adminId,'import_staff_csv','users',:newValues,:reason)`,
      { adminId: admin.id, newValues: JSON.stringify({ imported, updated }), reason },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/admin/import-export");
  revalidatePath("/admin/people");
  revalidatePath("/people");
  revalidatePath("/reports/staff");
}
