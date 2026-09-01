"use server";

import { revalidatePath } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { isAcademicPreparationRangeValid } from "@/lib/academic-calendar";
import { db } from "@/lib/db";
import {
  optionalDate,
  optionalInteger,
  requiredPositiveInteger,
  requiredText,
} from "@/lib/form-validation";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";

const workflowPath = "/admin/academic-year";

function requiredId(value: FormDataEntryValue | null, field: string) {
  return requiredPositiveInteger(value, field);
}

function requiredInt(value: FormDataEntryValue | null, field: string, min: number, max: number) {
  const number = optionalInteger(value, field, { min, max });
  if (number === null) throw new Error(`INVALID_${field}`);
  return number;
}

function dateValue(value: FormDataEntryValue | null, field: string) {
  const normalized = optionalDate(value, field);
  if (!normalized) throw new Error(`INVALID_${field}`);
  return normalized;
}

function checked(formData: FormData, name: string) {
  return formData.get(name) === "on";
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
  return levels[classLevel] ?? null;
}

async function audit(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  adminId: number,
  action: string,
  entityId: number | null,
  values: object,
  reason?: string | null,
) {
  await connection.execute(
    `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values,reason)
     VALUES(:adminId,:action,'academic_years',:entityId,:values,:reason)`,
    { action, adminId, entityId, reason: reason ?? null, values: JSON.stringify(values) },
  );
}

export async function prepareNextAcademicYear(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const sourceYearId = requiredId(formData.get("sourceYearId"), "SOURCE_YEAR");
  const buddhistYear = requiredInt(formData.get("buddhistYear"), "BUDDHIST_YEAR", 2400, 3000);
  const name = requiredText(formData.get("name"), "ACADEMIC_YEAR_NAME", 20);
  const startsOn = dateValue(formData.get("startsOn"), "STARTS_ON");
  const endsOn = dateValue(formData.get("endsOn"), "ENDS_ON");
  const term1StartsOn = dateValue(formData.get("term1StartsOn"), "TERM1_STARTS_ON");
  const term1EndsOn = dateValue(formData.get("term1EndsOn"), "TERM1_ENDS_ON");
  const term2StartsOn = dateValue(formData.get("term2StartsOn"), "TERM2_STARTS_ON");
  const term2EndsOn = dateValue(formData.get("term2EndsOn"), "TERM2_ENDS_ON");
  const copyAdvisors = checked(formData, "copyAdvisors");

  if (!isAcademicPreparationRangeValid({
    endsOn,
    startsOn,
    term1EndsOn,
    term1StartsOn,
    term2EndsOn,
    term2StartsOn,
  })) {
    throw new Error("INVALID_ACADEMIC_YEAR_RANGE");
  }

  const connection = await db.getConnection();
  let targetYearId = 0;
  try {
    await connection.beginTransaction();
    const [sourceYears] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM academic_years WHERE id=:sourceYearId FOR UPDATE`,
      { sourceYearId },
    );
    if (!sourceYears[0]) throw new Error("SOURCE_YEAR_NOT_FOUND");

    const [targetYears] = await connection.execute<RowDataPacket[]>(
      `SELECT id,is_active FROM academic_years WHERE buddhist_year=:buddhistYear FOR UPDATE`,
      { buddhistYear },
    );
    if (targetYears[0]) {
      targetYearId = Number(targetYears[0].id);
      if (targetYearId === sourceYearId || Number(targetYears[0].is_active) === 1) {
        throw new Error("TARGET_YEAR_ALREADY_ACTIVE");
      }
      await connection.execute(
        `UPDATE academic_years
         SET name=:name,starts_on=:startsOn,ends_on=:endsOn
         WHERE id=:targetYearId`,
        { endsOn, name, startsOn, targetYearId },
      );
    } else {
      const [yearResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO academic_years(buddhist_year,name,starts_on,ends_on,is_active)
         VALUES(:buddhistYear,:name,:startsOn,:endsOn,FALSE)`,
        { buddhistYear, endsOn, name, startsOn },
      );
      targetYearId = Number(yearResult.insertId);
    }

    await connection.execute(
      `INSERT INTO terms(academic_year_id,term_no,starts_on,ends_on,is_active)
       VALUES
        (:targetYearId,1,:term1StartsOn,:term1EndsOn,FALSE),
        (:targetYearId,2,:term2StartsOn,:term2EndsOn,FALSE)
       ON DUPLICATE KEY UPDATE starts_on=VALUES(starts_on),ends_on=VALUES(ends_on),is_active=FALSE`,
      { targetYearId, term1EndsOn, term1StartsOn, term2EndsOn, term2StartsOn },
    );

    await connection.execute(
      `INSERT INTO classrooms(academic_year_id,class_level,room,name)
       SELECT :targetYearId,class_level,room,name
       FROM classrooms
       WHERE academic_year_id=:sourceYearId
       ON DUPLICATE KEY UPDATE name=VALUES(name)`,
      { sourceYearId, targetYearId },
    );

    await connection.execute(
      `INSERT INTO classrooms(academic_year_id,class_level,room,name)
       SELECT :targetYearId,
              CASE class_level
                WHEN 'ม.1' THEN 'ม.2'
                WHEN 'ม.2' THEN 'ม.3'
                WHEN 'ม.3' THEN 'ม.4'
                WHEN 'ม.4' THEN 'ม.5'
                WHEN 'ม.5' THEN 'ม.6'
              END AS next_class_level,
              room,
              CONCAT(
                CASE class_level
                  WHEN 'ม.1' THEN 'ม.2'
                  WHEN 'ม.2' THEN 'ม.3'
                  WHEN 'ม.3' THEN 'ม.4'
                  WHEN 'ม.4' THEN 'ม.5'
                  WHEN 'ม.5' THEN 'ม.6'
                END,
                '/',
                room
              ) AS name
       FROM classrooms
       WHERE academic_year_id=:sourceYearId
         AND class_level IN ('ม.1','ม.2','ม.3','ม.4','ม.5')
       ON DUPLICATE KEY UPDATE name=VALUES(name)`,
      { sourceYearId, targetYearId },
    );

    if (copyAdvisors) {
      await connection.execute(
        `DELETE ca FROM classroom_advisors ca
         INNER JOIN classrooms c ON c.id=ca.classroom_id
         WHERE c.academic_year_id=:targetYearId`,
        { targetYearId },
      );
      await connection.execute(
        `INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary)
         SELECT target_c.id,ca.teacher_user_id,ca.is_primary
         FROM classroom_advisors ca
         INNER JOIN classrooms source_c ON source_c.id=ca.classroom_id
         INNER JOIN users advisor_user ON advisor_user.id=ca.teacher_user_id
           AND advisor_user.deleted_at IS NULL
         LEFT JOIN teachers advisor_teacher ON advisor_teacher.user_id=ca.teacher_user_id
         INNER JOIN classrooms target_c ON target_c.academic_year_id=:targetYearId
           AND target_c.class_level=source_c.class_level
           AND target_c.room=source_c.room
         WHERE source_c.academic_year_id=:sourceYearId
           AND advisor_user.role<>'trainee'
           AND advisor_teacher.deleted_at IS NULL
           AND COALESCE(advisor_teacher.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'`,
        { sourceYearId, targetYearId },
      );
    }

    await audit(connection, admin.id, "prepare_next_academic_year", targetYearId, {
      buddhistYear,
      copyAdvisors,
      endsOn,
      name,
      sourceYearId,
      startsOn,
      targetYearId,
    });
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath(workflowPath);
  revalidatePath("/admin/master-data");
}

export async function promoteStudentsToAcademicYear(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const sourceYearId = requiredId(formData.get("sourceYearId"), "SOURCE_YEAR");
  const targetYearId = requiredId(formData.get("targetYearId"), "TARGET_YEAR");
  const reason = requiredText(formData.get("reason"), "REASON", 255);
  if (sourceYearId === targetYearId) throw new Error("INVALID_TARGET_YEAR");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [sourceYears] = await connection.execute<RowDataPacket[]>(
      `SELECT id,DATE_FORMAT(ends_on,'%Y-%m-%d') ends_on FROM academic_years WHERE id=:sourceYearId FOR UPDATE`,
      { sourceYearId },
    );
    const [targetYears] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM academic_years WHERE id=:targetYearId FOR UPDATE`,
      { targetYearId },
    );
    const sourceYear = sourceYears[0];
    if (!sourceYear || !targetYears[0]) throw new Error("ACADEMIC_YEAR_NOT_FOUND");

    const [enrollments] = await connection.execute<RowDataPacket[]>(
      `SELECT se.student_id,se.student_number,c.class_level,c.room
       FROM student_enrollments se
       INNER JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
       INNER JOIN classrooms c ON c.id=se.classroom_id
       WHERE se.academic_year_id=:sourceYearId
         AND se.status='กำลังศึกษา'
         AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
       ORDER BY c.class_level,c.room,se.student_number`,
      { sourceYearId },
    );

    let promotedCount = 0;
    let graduatedCount = 0;

    for (const enrollment of enrollments) {
      const nextLevel = nextClassLevel(String(enrollment.class_level));
      const studentId = Number(enrollment.student_id);
      const studentNumber = Number(enrollment.student_number) || null;
      const room = Number(enrollment.room);

      if (!nextLevel) {
        graduatedCount += 1;
        continue;
      }

      const [targetClassrooms] = await connection.execute<RowDataPacket[]>(
        `SELECT id,class_level,room
         FROM classrooms
         WHERE academic_year_id=:targetYearId AND class_level=:classLevel AND room=:room
         LIMIT 1`,
        { classLevel: nextLevel, room, targetYearId },
      );
      const targetClassroom = targetClassrooms[0];
      if (!targetClassroom) {
        throw new Error(`TARGET_CLASSROOM_MISSING_${nextLevel}_${room}`);
      }

      await connection.execute(
        `INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status,enrolled_at)
         VALUES(:targetYearId,:studentId,:classroomId,:studentNumber,'กำลังศึกษา',${BANGKOK_DATE_SQL})
         ON DUPLICATE KEY UPDATE classroom_id=VALUES(classroom_id),
           student_number=VALUES(student_number),status=VALUES(status),exited_at=NULL`,
        { classroomId: targetClassroom.id, studentId, studentNumber, targetYearId },
      );
      promotedCount += 1;
    }

    await audit(connection, admin.id, "promote_students_to_academic_year", targetYearId, {
      graduatedCount,
      promotedCount,
      sourceYearId,
      targetYearId,
    }, reason);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath(workflowPath);
  revalidatePath("/admin/people");
  revalidatePath("/people");
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
}

export async function rollbackPreparedAcademicYear(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const targetYearId = requiredId(formData.get("targetYearId"), "TARGET_YEAR");
  const reason = requiredText(formData.get("reason"), "REASON", 255);

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [years] = await connection.execute<RowDataPacket[]>(
      `SELECT id,name,is_active FROM academic_years WHERE id=:targetYearId FOR UPDATE`,
      { targetYearId },
    );
    const year = years[0];
    if (!year) throw new Error("TARGET_YEAR_NOT_FOUND");
    if (Boolean(year.is_active)) throw new Error("CANNOT_ROLLBACK_ACTIVE_YEAR");

    const [attendanceRows] = await connection.execute<RowDataPacket[]>(
      `SELECT COUNT(*) count FROM student_attendance_sessions WHERE academic_year_id=:targetYearId`,
      { targetYearId },
    );
    if (Number(attendanceRows[0]?.count ?? 0) > 0) throw new Error("ROLLBACK_YEAR_HAS_ATTENDANCE");

    const [healthRows] = await connection.execute<RowDataPacket[]>(
      `SELECT COUNT(*) count FROM student_health_records WHERE academic_year_id=:targetYearId`,
      { targetYearId },
    );
    if (Number(healthRows[0]?.count ?? 0) > 0) throw new Error("ROLLBACK_YEAR_HAS_HEALTH_RECORDS");

    const [summaryRows] = await connection.execute<RowDataPacket[]>(
      `SELECT
         (SELECT COUNT(*) FROM classrooms WHERE academic_year_id=:targetYearId) classroom_count,
         (SELECT COUNT(*) FROM student_enrollments WHERE academic_year_id=:targetYearId) enrollment_count,
         (SELECT COUNT(*) FROM terms WHERE academic_year_id=:targetYearId) term_count`,
      { targetYearId },
    );

    await audit(connection, admin.id, "rollback_prepared_academic_year", targetYearId, {
      classroomCount: Number(summaryRows[0]?.classroom_count ?? 0),
      enrollmentCount: Number(summaryRows[0]?.enrollment_count ?? 0),
      targetYearId,
      termCount: Number(summaryRows[0]?.term_count ?? 0),
      yearName: year.name,
    }, reason);

    await connection.execute(`DELETE FROM student_enrollments WHERE academic_year_id=:targetYearId`, { targetYearId });
    await connection.execute(
      `DELETE ca FROM classroom_advisors ca
       INNER JOIN classrooms c ON c.id=ca.classroom_id
       WHERE c.academic_year_id=:targetYearId`,
      { targetYearId },
    );
    await connection.execute(`DELETE FROM classrooms WHERE academic_year_id=:targetYearId`, { targetYearId });
    await connection.execute(`DELETE FROM terms WHERE academic_year_id=:targetYearId`, { targetYearId });
    await connection.execute(`DELETE FROM academic_years WHERE id=:targetYearId`, { targetYearId });
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath(workflowPath);
  revalidatePath("/admin/master-data");
  revalidatePath("/admin/people");
  revalidatePath("/people");
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
}

export async function activateAcademicYear(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const targetYearId = requiredId(formData.get("targetYearId"), "TARGET_YEAR");
  const activeTermNo = requiredInt(formData.get("activeTermNo"), "ACTIVE_TERM", 1, 3);
  const reason = requiredText(formData.get("reason"), "REASON", 255);

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [currentYears] = await connection.execute<RowDataPacket[]>(
      `SELECT id,DATE_FORMAT(ends_on,'%Y-%m-%d') ends_on
       FROM academic_years
       WHERE is_active=TRUE
       ORDER BY id DESC
       FOR UPDATE`,
    );
    const currentYear = currentYears[0] ?? null;
    const [years] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM academic_years WHERE id=:targetYearId FOR UPDATE`,
      { targetYearId },
    );
    if (!years[0]) throw new Error("TARGET_YEAR_NOT_FOUND");
    await connection.execute(`SELECT id FROM terms WHERE is_active=TRUE FOR UPDATE`);
    const [terms] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM terms
       WHERE academic_year_id=:targetYearId AND term_no=:activeTermNo
       LIMIT 1 FOR UPDATE`,
      { activeTermNo, targetYearId },
    );
    if (!terms[0]) throw new Error("ACTIVE_TERM_NOT_FOUND");

    await connection.execute(
      `INSERT INTO student_status_history
        (student_id,academic_year_id,old_status_code,new_status_code,changed_on,reason,actor_user_id)
       SELECT s.id,:targetYearId,
              COALESCE(s.current_status_code,IF(s.status='กำลังศึกษา','studying','inactive')),
              'studying',${BANGKOK_DATE_SQL},:reason,:adminId
       FROM students s
       INNER JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=:targetYearId
       WHERE s.deleted_at IS NULL AND se.status='กำลังศึกษา'
         AND COALESCE(s.current_status_code,IF(s.status='กำลังศึกษา','studying','inactive'))<>'studying'`,
      { adminId: admin.id, reason, targetYearId },
    );
    await connection.execute(
      `UPDATE students s
       INNER JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=:targetYearId
       INNER JOIN classrooms c ON c.id=se.classroom_id
       SET s.current_status_code='studying',
           s.status='กำลังศึกษา',
           s.class_level=c.class_level,
           s.room=c.room
       WHERE s.deleted_at IS NULL AND se.status='กำลังศึกษา'`,
      { targetYearId },
    );
    await connection.execute(
      `UPDATE student_accounts sa
       INNER JOIN student_enrollments se
         ON se.student_id=sa.student_id AND se.academic_year_id=:targetYearId
       SET sa.locked_at=NULL,sa.session_version=sa.session_version+1
       WHERE se.status='กำลังศึกษา'`,
      { targetYearId },
    );

    if (currentYear && Number(currentYear.id) !== targetYearId) {
      await connection.execute(
        `INSERT INTO student_status_history
          (student_id,academic_year_id,old_status_code,new_status_code,changed_on,reason,actor_user_id)
         SELECT s.id,:currentYearId,
                COALESCE(s.current_status_code,IF(s.status='กำลังศึกษา','studying','inactive')),
                'graduated',COALESCE(:graduationDate,${BANGKOK_DATE_SQL}),:reason,:adminId
         FROM students s
         INNER JOIN student_enrollments old_se
           ON old_se.student_id=s.id AND old_se.academic_year_id=:currentYearId
         INNER JOIN classrooms old_c ON old_c.id=old_se.classroom_id
         LEFT JOIN student_enrollments new_se
           ON new_se.student_id=s.id AND new_se.academic_year_id=:targetYearId
         WHERE old_c.class_level='ม.6'
           AND old_se.status='กำลังศึกษา'
           AND new_se.id IS NULL
           AND s.deleted_at IS NULL
           AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))`,
        {
          adminId: admin.id,
          currentYearId: currentYear.id,
          graduationDate: currentYear.ends_on,
          reason,
          targetYearId,
        },
      );
      await connection.execute(
        `UPDATE students s
         INNER JOIN student_enrollments old_se ON old_se.student_id=s.id AND old_se.academic_year_id=:currentYearId
         INNER JOIN classrooms old_c ON old_c.id=old_se.classroom_id
         LEFT JOIN student_enrollments new_se ON new_se.student_id=s.id AND new_se.academic_year_id=:targetYearId
         SET s.current_status_code='graduated',
             s.status='จบการศึกษา',
             s.graduation_date=COALESCE(s.graduation_date,:graduationDate),
             s.class_level='',
             s.room=0
         WHERE old_c.class_level='ม.6'
           AND old_se.status='กำลังศึกษา'
           AND new_se.id IS NULL
           AND s.deleted_at IS NULL
           AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))`,
        { currentYearId: currentYear.id, graduationDate: currentYear.ends_on, targetYearId },
      );
      await connection.execute(
        `UPDATE student_accounts sa
         INNER JOIN students s ON s.id=sa.student_id
         INNER JOIN student_enrollments old_se
           ON old_se.student_id=s.id AND old_se.academic_year_id=:currentYearId
         INNER JOIN classrooms old_c ON old_c.id=old_se.classroom_id
         LEFT JOIN student_enrollments new_se
           ON new_se.student_id=s.id AND new_se.academic_year_id=:targetYearId
         SET sa.locked_at=COALESCE(sa.locked_at,NOW()),
             sa.session_version=sa.session_version+1
         WHERE old_c.class_level='ม.6'
           AND old_se.status='กำลังศึกษา'
           AND new_se.id IS NULL`,
        { currentYearId: currentYear.id, targetYearId },
      );
    }

    await connection.execute(`UPDATE academic_years SET is_active=FALSE`);
    await connection.execute(`UPDATE academic_years SET is_active=TRUE WHERE id=:targetYearId`, { targetYearId });
    await connection.execute(`UPDATE terms SET is_active=FALSE`);
    await connection.execute(`UPDATE terms SET is_active=TRUE WHERE id=:termId`, { termId: terms[0].id });
    await audit(connection, admin.id, "activate_academic_year", targetYearId, {
      activeTermNo,
      targetYearId,
    }, reason);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath(workflowPath);
  revalidatePath("/admin/master-data");
  revalidatePath("/admin/people");
  revalidatePath("/people");
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
}
