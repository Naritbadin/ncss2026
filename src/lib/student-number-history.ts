import type { Connection } from "mysql2/promise";

export async function recordStudentNumberChange(
  connection: Connection,
  values: {
    studentId: number;
    academicYearId: number;
    classroomId: number;
    oldNumber: number | null;
    newNumber: number | null;
    actorUserId?: number;
    reason?: string;
  },
) {
  if (values.newNumber == null || values.oldNumber === values.newNumber) return;
  await connection.execute(
    `INSERT INTO student_number_changes
      (student_id,academic_year_id,classroom_id,old_number,new_number,changed_at,actor_user_id,reason)
     VALUES(:studentId,:academicYearId,:classroomId,:oldNumber,:newNumber,UTC_TIMESTAMP(6),:actorUserId,:reason)`,
    { ...values, actorUserId: values.actorUserId ?? null, reason: values.reason ?? null },
  );
}
