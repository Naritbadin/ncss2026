"use server";

import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";

import type { ActionResult } from "@/actions/attendance";
import { auditJson } from "@/lib/audit-policy";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { optionalDate, requiredPositiveInteger } from "@/lib/form-validation";
import { bangkokNow } from "@/lib/school-time";
import {
  isStudentBirthDateAllowed,
  studentBirthDateScope,
} from "@/lib/student-birthdate-access";

type StudentBirthDateRow = RowDataPacket & {
  birth_date: string | null;
  id: number;
};

function birthDateErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const messages: Record<string, string> = {
    INVALID_STUDENT_BIRTH_DATE: "กรุณาระบุวันเดือนปีเกิดให้ถูกต้อง และต้องไม่เป็นวันที่ในอนาคต",
    INVALID_STUDENT_ID: "ไม่พบรหัสนักเรียนที่ต้องการแก้ไข กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง",
    STUDENT_BIRTH_DATE_DENIED: "คุณไม่มีสิทธิ์แก้ไขวันเกิดของนักเรียนคนนี้ หรือรายการไม่ได้อยู่ในปีการศึกษาปัจจุบัน",
  };

  return messages[message] ?? "บันทึกวันเกิดไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง";
}

export async function updateStudentBirthDateAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  const user = await requireRole(["admin", "teacher", "trainee"]);

  try {
    const studentId = requiredPositiveInteger(formData.get("studentId"), "STUDENT_ID");
    const birthDate = optionalDate(formData.get("birthDate"), "STUDENT_BIRTH_DATE");
    const today = bangkokNow().date;
    if (!birthDate || !isStudentBirthDateAllowed(birthDate, today)) {
      throw new Error("INVALID_STUDENT_BIRTH_DATE");
    }

    const scope = studentBirthDateScope(user.role);
    const connection = await db.getConnection();

    try {
      await connection.beginTransaction();
      const [students] = await connection.execute<StudentBirthDateRow[]>(
        `SELECT s.id,DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date
         FROM students s
         WHERE s.id=:studentId
           AND s.deleted_at IS NULL
           AND (
             s.current_status_code='studying'
             OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา')
           )
           AND EXISTS (
             SELECT 1
             FROM student_enrollments se
             INNER JOIN academic_years ay
               ON ay.id=se.academic_year_id AND ay.is_active=TRUE
             WHERE se.student_id=s.id
               AND se.status='กำลังศึกษา'
               AND (
                 :isAdmin=1
                 OR EXISTS (
                   SELECT 1
                   FROM classroom_advisors ca
                   WHERE ca.classroom_id=se.classroom_id
                     AND ca.teacher_user_id=:userId
                 )
               )
           )
         LIMIT 1
         FOR UPDATE`,
        {
          isAdmin: scope === "all" ? 1 : 0,
          studentId,
          userId: user.id,
        },
      );
      const student = students[0];
      if (!student) throw new Error("STUDENT_BIRTH_DATE_DENIED");

      const oldBirthDate = student.birth_date ? String(student.birth_date) : null;
      if (oldBirthDate !== birthDate) {
        await connection.execute(
          `UPDATE students SET birth_date=:birthDate WHERE id=:studentId`,
          { birthDate, studentId },
        );
        await connection.execute(
          `UPDATE student_accounts
           SET session_version=session_version+1
           WHERE student_id=:studentId`,
          { studentId },
        );
        await connection.execute(
          `INSERT INTO audit_logs
            (actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
           VALUES
            (:actorId,'update_student_birth_date','students',:studentId,:oldValues,:newValues,:reason)`,
          {
            actorId: user.id,
            newValues: auditJson({ birthDate }),
            oldValues: auditJson({ birthDate: oldBirthDate }),
            reason: "จัดการวันเกิดเพื่อเปิดใช้งานบัญชีนักเรียน",
            studentId,
          },
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    revalidatePath("/student-access");
    revalidatePath("/admin/data-health");
    revalidatePath(`/people/students/${studentId}`);
    revalidatePath(`/information/students/${studentId}`);
    return { ok: true, message: "บันทึกวันเกิดแล้ว นักเรียนใช้วันเกิดนี้เข้าสู่ระบบได้ทันที" };
  } catch (error) {
    return { ok: false, message: birthDateErrorMessage(error) };
  }
}
