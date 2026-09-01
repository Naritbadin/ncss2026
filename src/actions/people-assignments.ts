"use server";

import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";

import { nullableNumber, requiredNumber } from "@/actions/people-form";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { requiredText as validatedRequiredText } from "@/lib/form-validation";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";
import { isEligibleClassroomAdvisor, type StaffSystemRole } from "@/lib/staff-role";

export async function updateAdvisorAssignmentAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const teacherUserId = requiredNumber(formData.get("teacherUserId"), "TEACHER_USER_ID");
  const classroomId = nullableNumber(formData.get("classroomId"), "CLASSROOM_ID");
  const reason = validatedRequiredText(formData.get("reason"), "REASON", 255);

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [activeYears] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1`,
    );
    const activeYearId = Number(activeYears[0]?.id);
    if (!activeYearId) throw new Error("ACTIVE_YEAR_REQUIRED");

    const [teachers] = await connection.execute<RowDataPacket[]>(
      `SELECT u.id,u.firstname,u.lastname,u.role,t.employment_status,
              DATE_FORMAT(t.deleted_at,'%Y-%m-%d %H:%i:%s') teacher_deleted_at
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       WHERE u.id=:teacherUserId AND u.role IN ('teacher','admin','executive','trainee') AND u.deleted_at IS NULL
       FOR UPDATE`,
      { teacherUserId },
    );
    if (!teachers[0]) throw new Error("STAFF_NOT_FOUND");
    if (classroomId && !isEligibleClassroomAdvisor(
      teachers[0].role as StaffSystemRole,
      teachers[0].employment_status ? String(teachers[0].employment_status) : null,
      Boolean(teachers[0].teacher_deleted_at),
    )) {
      throw new Error("INACTIVE_ADVISOR_DENIED");
    }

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
  const studentId = requiredNumber(formData.get("studentId"), "STUDENT_ID");
  const classroomId = nullableNumber(formData.get("classroomId"), "CLASSROOM_ID");
  const studentNumber = nullableNumber(formData.get("studentNumber"), "STUDENT_NUMBER");
  const reason = validatedRequiredText(formData.get("reason"), "REASON", 255);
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
         VALUES(:activeYearId,:studentId,:classroomId,:studentNumber,'กำลังศึกษา',${BANGKOK_DATE_SQL})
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
