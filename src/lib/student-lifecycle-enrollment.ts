import type { Connection, RowDataPacket } from "mysql2/promise";

import { BANGKOK_DATE_SQL } from "./school-time.ts";
import { recordStudentNumberChange } from "./student-number-history.ts";

async function archiveEnrollment(
  connection: Connection,
  enrollmentId: number,
  exitReason: string,
  exitDate: string | null = null,
) {
  await connection.execute(
    `INSERT INTO student_enrollment_history
       (student_id,academic_year_id,classroom_id,student_number,enrolled_at,exited_at,exit_reason)
     SELECT se.student_id,se.academic_year_id,se.classroom_id,se.student_number,
            COALESCE(se.enrolled_at,ay.starts_on),COALESCE(se.exited_at,:exitDate,${BANGKOK_DATE_SQL}),:exitReason
     FROM student_enrollments se
     INNER JOIN academic_years ay ON ay.id=se.academic_year_id
     WHERE se.id=:enrollmentId
       AND NOT EXISTS (
         SELECT 1 FROM student_enrollment_history history
         WHERE history.student_id=se.student_id
           AND history.academic_year_id=se.academic_year_id
           AND history.classroom_id=se.classroom_id
           AND history.student_number <=> se.student_number
           AND history.enrolled_at=COALESCE(se.enrolled_at,ay.starts_on)
           AND history.exited_at=COALESCE(se.exited_at,:exitDate,${BANGKOK_DATE_SQL})
       )`,
    { enrollmentId, exitDate, exitReason },
  );
}

export async function closeActiveStudentEnrollment(
  connection: Connection,
  studentId: number,
  statusCode: string,
  exitDate: string | null = null,
) {
  const enrollmentStatus: Record<string, string> = {
    transferred: "ย้ายออก",
    dropped_out: "ออกกลางคัน",
    suspended: "พักการเรียน",
    graduated: "สำเร็จการศึกษา",
  };
  const status = enrollmentStatus[statusCode];
  if (!status) throw new Error("INVALID_ENROLLMENT_EXIT_STATUS");
  const [activeRows] = await connection.execute<RowDataPacket[]>(
    `SELECT se.id,DATE_FORMAT(COALESCE(se.enrolled_at,ay.starts_on),'%Y-%m-%d') enrolled_at,
       DATE_FORMAT(${BANGKOK_DATE_SQL},'%Y-%m-%d') today
     FROM student_enrollments se
     INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
     WHERE se.student_id=:studentId AND se.status='กำลังศึกษา'
     FOR UPDATE`,
    { studentId },
  );
  if (exitDate && activeRows.some((row) => exitDate < String(row.enrolled_at) || exitDate > String(row.today))) {
    throw new Error("STUDENT_EXIT_DATE_OUTSIDE_ENROLLMENT");
  }
  for (const row of activeRows) {
    await archiveEnrollment(connection, Number(row.id), status, exitDate);
  }
  await connection.execute(
    `UPDATE student_enrollments se
     INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
     SET se.status=:status,se.exited_at=COALESCE(se.exited_at,:exitDate,${BANGKOK_DATE_SQL})
     WHERE se.student_id=:studentId`,
    { exitDate, status, studentId },
  );
}

export async function reopenStudentEnrollment(
  connection: Connection,
  studentId: number,
  yearId: number,
  classroomId: number,
  studentNumber: number | null,
  change?: { actorUserId?: number; reason?: string },
) {
  const [classrooms] = await connection.execute<RowDataPacket[]>(
    `SELECT c.class_level,c.room
     FROM classrooms c
     INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
     WHERE c.id=:classroomId AND c.academic_year_id=:yearId
     LIMIT 1 FOR UPDATE`,
    { classroomId, yearId },
  );
  const classroom = classrooms[0];
  if (!classroom) throw new Error("CLASSROOM_NOT_IN_ACTIVE_YEAR");

  const [duplicates] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM student_enrollments
     WHERE classroom_id=:classroomId AND student_number=:studentNumber
       AND status='กำลังศึกษา' AND student_id<>:studentId
     LIMIT 1 FOR UPDATE`,
    { classroomId, studentId, studentNumber },
  );
  if (duplicates[0]) throw new Error("DUPLICATE_STUDENT_NUMBER");

  const [existingRows] = await connection.execute<RowDataPacket[]>(
    `SELECT id,classroom_id,student_number,status FROM student_enrollments
     WHERE student_id=:studentId AND academic_year_id=:yearId
     LIMIT 1 FOR UPDATE`,
    { studentId, yearId },
  );
  if (existingRows[0]) {
    const existing = existingRows[0];
    if (Number(existing.classroom_id) === classroomId && existing.status === "กำลังศึกษา") {
      await recordStudentNumberChange(connection, {
        studentId,
        academicYearId: yearId,
        classroomId,
        oldNumber: existing.student_number == null ? null : Number(existing.student_number),
        newNumber: studentNumber,
        actorUserId: change?.actorUserId,
        reason: change?.reason,
      });
    }
    const placementChanged = Number(existing.classroom_id) !== classroomId
      || (existing.student_number == null ? null : Number(existing.student_number)) !== studentNumber;
    const returning = existing.status !== "กำลังศึกษา";
    if (returning && studentNumber == null) throw new Error("RETURN_CLASSROOM_AND_NUMBER_REQUIRED");
    if (placementChanged || returning) {
      await archiveEnrollment(
        connection,
        Number(existing.id),
        returning ? String(existing.status) : "ย้ายห้องหรือเปลี่ยนเลขที่",
      );
    }
    await connection.execute(
      `UPDATE student_enrollments
       SET classroom_id=:classroomId,student_number=:studentNumber,
           status='กำลังศึกษา',exited_at=NULL,
           enrolled_at=CASE WHEN :resetEnrollmentDate=1 THEN ${BANGKOK_DATE_SQL} ELSE enrolled_at END
       WHERE id=:enrollmentId`,
      { classroomId, enrollmentId: existing.id, resetEnrollmentDate: placementChanged || returning ? 1 : 0, studentNumber },
    );
  } else {
    await connection.execute(
      `INSERT INTO student_enrollments
         (academic_year_id,student_id,classroom_id,student_number,status,enrolled_at)
       VALUES(:yearId,:studentId,:classroomId,:studentNumber,'กำลังศึกษา',${BANGKOK_DATE_SQL})`,
      { classroomId, studentId, studentNumber, yearId },
    );
  }
  return { classLevel: String(classroom.class_level), room: Number(classroom.room) };
}
