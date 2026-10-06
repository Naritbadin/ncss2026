import type { Connection, RowDataPacket } from "mysql2/promise";

import { BANGKOK_DATE_SQL } from "./school-time.ts";

export function assertPreparedNextYear(
  source: { buddhistYear: number; isActive: boolean },
  target: { buddhistYear: number; isActive: boolean },
) {
  if (
    !source.isActive
    || target.isActive
    || target.buddhistYear !== source.buddhistYear + 1
  ) throw new Error("TARGET_YEAR_NOT_PREPARED_NEXT_YEAR");
}

function nextClassLevel(classLevel: string) {
  const levels: Record<string, string | null> = {
    "ม.1": "ม.2",
    "ม.2": "ม.3",
    "ม.3": "ม.4",
    "ม.4": "ม.5",
    "ม.5": "ม.6",
    "ม.6": null,
  };
  if (!(classLevel in levels)) throw new Error("SOURCE_CLASS_LEVEL_INVALID");
  return levels[classLevel];
}

export async function promoteStudentEnrollments(
  connection: Connection,
  sourceYearId: number,
  targetYearId: number,
) {
  const [sourceRows] = await connection.execute<RowDataPacket[]>(
    `SELECT se.student_id,se.student_number,c.class_level,c.room,c.academic_year_id classroom_year_id
     FROM student_enrollments se
     INNER JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
     INNER JOIN classrooms c ON c.id=se.classroom_id
     WHERE se.academic_year_id=:sourceYearId
       AND se.status='กำลังศึกษา'
       AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
     ORDER BY c.class_level,c.room,se.student_number`,
    { sourceYearId },
  );
  const [targetRooms] = await connection.execute<RowDataPacket[]>(
    `SELECT id,class_level,room
     FROM classrooms WHERE academic_year_id=:targetYearId`,
    { targetYearId },
  );
  const [existingRows] = await connection.execute<RowDataPacket[]>(
    `SELECT se.student_id,se.status,c.class_level,c.academic_year_id classroom_year_id
     FROM student_enrollments se
     INNER JOIN classrooms c ON c.id=se.classroom_id
     WHERE se.academic_year_id=:targetYearId
     FOR UPDATE`,
    { targetYearId },
  );
  const roomByLevelAndNumber = new Map(
    targetRooms.map((room) => [`${room.class_level}:${room.room}`, Number(room.id)]),
  );
  const existingByStudent = new Map(
    existingRows.map((row) => [Number(row.student_id), row]),
  );

  const inserts = [];
  let graduatedCount = 0;
  let preservedCount = 0;
  for (const source of sourceRows) {
    if (Number(source.classroom_year_id) !== sourceYearId) {
      throw new Error("SOURCE_CLASSROOM_YEAR_MISMATCH");
    }
    const nextLevel = nextClassLevel(String(source.class_level));
    if (!nextLevel) {
      graduatedCount += 1;
      continue;
    }
    const defaultClassroomId = roomByLevelAndNumber.get(`${nextLevel}:${source.room}`);
    if (!defaultClassroomId) {
      throw new Error(`TARGET_CLASSROOM_MISSING_${nextLevel}_${source.room}`);
    }
    const studentId = Number(source.student_id);
    const existing = existingByStudent.get(studentId);
    if (existing) {
      if (
        String(existing.status) !== "กำลังศึกษา"
        || Number(existing.classroom_year_id) !== targetYearId
        || String(existing.class_level) !== nextLevel
      ) {
        throw new Error("TARGET_ENROLLMENT_INVALID");
      }
      preservedCount += 1;
      continue;
    }
    inserts.push({
      classroomId: defaultClassroomId,
      studentId,
      studentNumber: Number(source.student_number) || null,
    });
  }

  for (const row of inserts) {
    await connection.execute(
      `INSERT INTO student_enrollments
        (academic_year_id,student_id,classroom_id,student_number,status,enrolled_at)
       VALUES(:targetYearId,:studentId,:classroomId,:studentNumber,'กำลังศึกษา',${BANGKOK_DATE_SQL})`,
      { ...row, targetYearId },
    );
  }
  return { createdCount: inserts.length, graduatedCount, preservedCount };
}

export async function assertTransitionReadyForActivation(
  connection: Connection,
  sourceYearId: number,
  targetYearId: number,
) {
  // Preparation is a snapshot, not permission to reactivate a pupil who has
  // since left. Lock the target pupils until activation commits so lifecycle
  // updates cannot race this check and the account-unlock statements.
  const [targetStudents] = await connection.execute<RowDataPacket[]>(
    `SELECT s.id,s.deleted_at,
            COALESCE(s.current_status_code,IF(s.status='กำลังศึกษา','studying','inactive')) current_status_code
     FROM student_enrollments se
     INNER JOIN students s ON s.id=se.student_id
     WHERE se.academic_year_id=:targetYearId AND se.status='กำลังศึกษา'
     FOR UPDATE`,
    { targetYearId },
  );
  if (targetStudents.some((student) => student.deleted_at || student.current_status_code !== "studying")) {
    throw new Error("TARGET_STUDENT_STATUS_CHANGED");
  }
  const [[invalidTargetRoom]] = await connection.execute<RowDataPacket[]>(
    `SELECT COUNT(*) invalid_count
     FROM student_enrollments se
     INNER JOIN classrooms c ON c.id=se.classroom_id
     WHERE se.academic_year_id=:targetYearId
       AND c.academic_year_id<>:targetYearId`,
    { targetYearId },
  );
  if (Number(invalidTargetRoom?.invalid_count ?? 0) > 0) {
    throw new Error("TARGET_CLASSROOM_YEAR_MISMATCH");
  }
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT se.student_id,c.class_level source_level,c.academic_year_id source_room_year,
            target_se.status target_status,target_c.class_level target_level,
            target_c.academic_year_id target_room_year
     FROM student_enrollments se
     INNER JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
     INNER JOIN classrooms c ON c.id=se.classroom_id
     LEFT JOIN student_enrollments target_se
       ON target_se.student_id=se.student_id AND target_se.academic_year_id=:targetYearId
     LEFT JOIN classrooms target_c ON target_c.id=target_se.classroom_id
     WHERE se.academic_year_id=:sourceYearId
       AND se.status='กำลังศึกษา'
       AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))`,
    { sourceYearId, targetYearId },
  );
  for (const row of rows) {
    if (Number(row.source_room_year) !== sourceYearId) {
      throw new Error("SOURCE_CLASSROOM_YEAR_MISMATCH");
    }
    const nextLevel = nextClassLevel(String(row.source_level));
    if (!nextLevel) continue;
    if (
      String(row.target_status) !== "กำลังศึกษา"
      || String(row.target_level) !== nextLevel
      || Number(row.target_room_year) !== targetYearId
    ) {
      throw new Error("TARGET_ENROLLMENTS_INCOMPLETE");
    }
  }
  return { eligibleCount: rows.filter((row) => String(row.source_level) !== "ม.6").length };
}

export async function copyActiveAdvisorsToPreparedRooms(
  connection: Connection,
  sourceYearId: number,
  targetYearId: number,
) {
  const [emptyTargetRooms] = await connection.execute<RowDataPacket[]>(
    `SELECT target_c.id target_id,source_c.id source_id
     FROM classrooms target_c
     INNER JOIN classrooms source_c
       ON source_c.academic_year_id=:sourceYearId
       AND source_c.class_level=target_c.class_level
       AND source_c.room=target_c.room
     WHERE target_c.academic_year_id=:targetYearId
       AND NOT EXISTS (
         SELECT 1 FROM classroom_advisors existing
         WHERE existing.classroom_id=target_c.id
       )`,
    { sourceYearId, targetYearId },
  );
  for (const room of emptyTargetRooms) {
    const [sourceAdvisors] = await connection.execute<RowDataPacket[]>(
      `SELECT ca.is_primary,
              advisor_user.id active_user_id,
              advisor_teacher.user_id active_teacher_id
       FROM classroom_advisors ca
       LEFT JOIN users advisor_user ON advisor_user.id=ca.teacher_user_id
         AND advisor_user.deleted_at IS NULL
       LEFT JOIN teachers advisor_teacher ON advisor_teacher.user_id=ca.teacher_user_id
         AND advisor_teacher.deleted_at IS NULL
         AND COALESCE(advisor_teacher.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
       WHERE ca.classroom_id=:sourceId`,
      { sourceId: room.source_id },
    );
    const eligiblePrimaryCount = sourceAdvisors.filter(
      (advisor) => advisor.active_user_id && advisor.active_teacher_id && Number(advisor.is_primary) === 1,
    ).length;
    if (sourceAdvisors.length > 0 && eligiblePrimaryCount !== 1) {
      throw new Error("SOURCE_ADVISOR_PRIMARY_INVALID");
    }
    await connection.execute(
      `INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary)
       SELECT :targetId,ca.teacher_user_id,ca.is_primary
       FROM classroom_advisors ca
       INNER JOIN users advisor_user ON advisor_user.id=ca.teacher_user_id
         AND advisor_user.deleted_at IS NULL
       INNER JOIN teachers advisor_teacher ON advisor_teacher.user_id=ca.teacher_user_id
         AND advisor_teacher.deleted_at IS NULL
         AND COALESCE(advisor_teacher.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
       WHERE ca.classroom_id=:sourceId`,
      { sourceId: room.source_id, targetId: room.target_id },
    );
  }
}
