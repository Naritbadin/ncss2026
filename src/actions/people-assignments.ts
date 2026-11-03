"use server";

import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";

import { nullableNumber, requiredNumber } from "@/actions/people-form";
import { requireRole } from "@/lib/auth";
import { parseClassroomAdvisorSelection } from "@/lib/classroom-advisor-selection";
import { promoteFirstAdvisorIfNeeded } from "@/lib/classroom-advisor-integrity";
import { db } from "@/lib/db";
import { requiredText as validatedRequiredText } from "@/lib/form-validation";
import { reopenStudentEnrollment } from "@/lib/student-lifecycle-enrollment";
import { isEligibleClassroomAdvisor, type StaffSystemRole } from "@/lib/staff-role";

export async function updateClassroomAdvisorsAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const selection = parseClassroomAdvisorSelection(formData);
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const [classroomRows] = await connection.execute<RowDataPacket[]>(
      `SELECT c.id,c.name,c.academic_year_id
       FROM classrooms c
       INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
       WHERE c.id=:classroomId
       LIMIT 1 FOR UPDATE`,
      { classroomId: selection.classroomId },
    );
    if (!classroomRows[0]) throw new Error("CLASSROOM_NOT_FOUND");

    const [oldAssignments] = await connection.execute<RowDataPacket[]>(
      `SELECT ca.teacher_user_id,ca.is_primary
       FROM classroom_advisors ca
       WHERE ca.classroom_id=:classroomId
       ORDER BY ca.is_primary DESC,ca.id
       FOR UPDATE`,
      { classroomId: selection.classroomId },
    );

    let movedAssignments: RowDataPacket[] = [];
    if (selection.advisorUserIds.length > 0) {
      const placeholders = selection.advisorUserIds.map(() => "?").join(",");
      const [staffRows] = await connection.query<RowDataPacket[]>(
        `SELECT u.id,u.role,t.employment_status,
                DATE_FORMAT(t.deleted_at,'%Y-%m-%d %H:%i:%s') teacher_deleted_at
         FROM users u
         INNER JOIN teachers t ON t.user_id=u.id
         WHERE u.id IN (${placeholders})
           AND u.role IN ('teacher','admin','executive','trainee')
           AND u.deleted_at IS NULL
         FOR UPDATE`,
        selection.advisorUserIds,
      );
      if (staffRows.length !== selection.advisorUserIds.length) {
        throw new Error("STAFF_NOT_FOUND");
      }
      if (staffRows.some((row) => !isEligibleClassroomAdvisor(
        row.role as StaffSystemRole,
        row.employment_status ? String(row.employment_status) : null,
        Boolean(row.teacher_deleted_at),
      ))) {
        throw new Error("INACTIVE_ADVISOR_DENIED");
      }

      const [currentRoomRows] = await connection.query<RowDataPacket[]>(
        `SELECT ca.classroom_id,ca.teacher_user_id,ca.is_primary,c.name classroom_name
         FROM classroom_advisors ca
         INNER JOIN classrooms c ON c.id=ca.classroom_id
         WHERE c.academic_year_id=?
           AND ca.classroom_id<>?
           AND ca.teacher_user_id IN (${placeholders})
         FOR UPDATE`,
        [
          classroomRows[0].academic_year_id,
          selection.classroomId,
          ...selection.advisorUserIds,
        ],
      );
      movedAssignments = currentRoomRows;

      const movedAssignmentCounts = new Map<number, number>();
      for (const row of movedAssignments) {
        const userId = Number(row.teacher_user_id);
        movedAssignmentCounts.set(userId, (movedAssignmentCounts.get(userId) ?? 0) + 1);
      }
      if ([...movedAssignmentCounts.values()].some((count) => count > 1)) {
        throw new Error("ADVISOR_MULTIPLE_ASSIGNMENTS_REVIEW_REQUIRED");
      }
      const acknowledgedMoveUserIds = new Set(selection.acknowledgedMoveUserIds);
      if ([...movedAssignmentCounts.keys()].some((userId) => !acknowledgedMoveUserIds.has(userId))) {
        throw new Error("ADVISOR_MOVE_CONFIRMATION_REQUIRED");
      }

      await connection.query(
        `DELETE ca FROM classroom_advisors ca
         INNER JOIN classrooms c ON c.id=ca.classroom_id
         WHERE c.academic_year_id=?
           AND ca.classroom_id<>?
           AND ca.teacher_user_id IN (${placeholders})`,
        [
          classroomRows[0].academic_year_id,
          selection.classroomId,
          ...selection.advisorUserIds,
        ],
      );
    }

    await connection.execute(
      "DELETE FROM classroom_advisors WHERE classroom_id=:classroomId",
      { classroomId: selection.classroomId },
    );

    for (const teacherUserId of selection.advisorUserIds) {
      await connection.execute(
        `INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary)
         VALUES(:classroomId,:teacherUserId,:isPrimary)`,
        {
          classroomId: selection.classroomId,
          isPrimary: teacherUserId === selection.primaryAdvisorUserId,
          teacherUserId,
        },
      );
    }

    const affectedRoomIds = [
      ...new Set(
        movedAssignments
          .map((row) => Number(row.classroom_id))
          .filter((id) => id > 0 && id !== selection.classroomId),
      ),
    ];
    for (const affectedRoomId of affectedRoomIds) {
      await promoteFirstAdvisorIfNeeded(connection, affectedRoomId);
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'update_classroom_advisors','classroom_advisors',:classroomId,:oldValues,:newValues,:reason)`,
      {
        adminId: admin.id,
        classroomId: selection.classroomId,
        newValues: JSON.stringify({
          advisorUserIds: selection.advisorUserIds,
          primaryAdvisorUserId: selection.primaryAdvisorUserId,
        }),
        oldValues: JSON.stringify({
          advisors: oldAssignments,
          movedFromOtherClassrooms: movedAssignments,
        }),
        reason: selection.reason,
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/admin/master-data");
  revalidatePath("/admin/data-health");
  revalidatePath("/people");
  revalidatePath("/admin/people");
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
}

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
        `SELECT id FROM classrooms
         WHERE id=:classroomId AND academic_year_id=:activeYearId
         LIMIT 1 FOR UPDATE`,
        { activeYearId, classroomId },
      );
      if (!classrooms[0]) throw new Error("CLASSROOM_NOT_FOUND");
    }

    const [oldAssignments] = await connection.execute<RowDataPacket[]>(
      `SELECT ca.classroom_id,ca.is_primary,c.name classroom_name
       FROM classroom_advisors ca
       INNER JOIN classrooms c ON c.id=ca.classroom_id
       WHERE ca.teacher_user_id=:teacherUserId AND c.academic_year_id=:activeYearId
       FOR UPDATE`,
      { activeYearId, teacherUserId },
    );
    const wasPrimaryInTarget = classroomId !== null && oldAssignments.some(
      (assignment) => Number(assignment.classroom_id) === classroomId && Boolean(assignment.is_primary),
    );

    await connection.execute(
      `DELETE ca FROM classroom_advisors ca
       INNER JOIN classrooms c ON c.id=ca.classroom_id
       WHERE ca.teacher_user_id=:teacherUserId AND c.academic_year_id=:activeYearId`,
      { activeYearId, teacherUserId },
    );

    for (const oldAssignment of oldAssignments) {
      if (!oldAssignment.is_primary) continue;
      const oldClassroomId = Number(oldAssignment.classroom_id);
      if (oldClassroomId === classroomId) continue;
      await promoteFirstAdvisorIfNeeded(connection, oldClassroomId);
    }

    if (classroomId) {
      const [primaryAdvisors] = await connection.execute<RowDataPacket[]>(
        `SELECT id FROM classroom_advisors
         WHERE classroom_id=:classroomId AND is_primary=TRUE
         LIMIT 1
         FOR UPDATE`,
        { classroomId },
      );
      await connection.execute(
        `INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary)
         VALUES(:classroomId,:teacherUserId,:isPrimary)`,
        {
          classroomId,
          isPrimary: wasPrimaryInTarget || primaryAdvisors.length === 0,
          teacherUserId,
        },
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
  if (!classroomId) throw new Error("ENROLLMENT_REMOVAL_REQUIRES_STATUS_CHANGE");
  if (!studentNumber) throw new Error("STUDENT_NUMBER_REQUIRED");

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
    if (!isStudying) throw new Error("INACTIVE_STUDENT_CLASSROOM_DENIED");

    const [oldRows] = await connection.execute<RowDataPacket[]>(
      `SELECT se.classroom_id,se.student_number,se.status,c.class_level,c.room
       FROM student_enrollments se
       LEFT JOIN classrooms c ON c.id=se.classroom_id
       WHERE se.student_id=:studentId AND se.academic_year_id=:activeYearId
       FOR UPDATE`,
      { activeYearId, studentId },
    );

    const classroom = await reopenStudentEnrollment(
      connection,
      studentId,
      activeYearId,
      classroomId,
      studentNumber,
      { actorUserId: admin.id, reason },
    );
    await connection.execute(
      `UPDATE students SET class_level=:classLevel,room=:room WHERE id=:studentId`,
      { classLevel: classroom.classLevel, room: classroom.room, studentId },
    );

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

  // The enrollment form refreshes after receiving its result. Revalidating its
  // server tree here can strand the pending form before feedback is rendered.
}
