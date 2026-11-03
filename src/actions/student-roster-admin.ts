"use server";

import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { recordStudentNumberChange } from "@/lib/student-number-history";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";
import { peopleErrorMessage } from "@/lib/people-error-message";
import type { ActionResult } from "@/actions/attendance";

function idsFromForm(value: FormDataEntryValue | null) {
  let ids: unknown;
  try { ids = JSON.parse(String(value ?? "")); } catch { throw new Error("INVALID_ROSTER_SELECTION"); }
  if (!Array.isArray(ids) || ids.length > 1000 || ids.some((id) => !Number.isSafeInteger(id) || id <= 0)
      || new Set(ids).size !== ids.length) throw new Error("INVALID_ROSTER_SELECTION");
  return ids as number[];
}

async function saveStudentNumbers(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const classroomId = Number(formData.get("classroomId"));
  const orderedIds = idsFromForm(formData.get("orderedIds"));
  const expected = String(formData.get("expected") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!Number.isSafeInteger(classroomId) || classroomId <= 0 || !reason || reason.length > 255) {
    throw new Error("INVALID_ROSTER_SELECTION");
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [classrooms] = await connection.execute<RowDataPacket[]>(
      `SELECT c.id,c.academic_year_id FROM classrooms c
       JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
       WHERE c.id=:classroomId FOR UPDATE`, { classroomId },
    );
    if (!classrooms[0]) throw new Error("CLASSROOM_NOT_IN_ACTIVE_YEAR");
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT se.id,se.student_id,se.student_number,s.deleted_at
       FROM student_enrollments se JOIN students s ON s.id=se.student_id
       WHERE se.classroom_id=:classroomId AND se.academic_year_id=:yearId
         AND se.status='กำลังศึกษา' ORDER BY se.student_id FOR UPDATE`,
      { classroomId, yearId: classrooms[0].academic_year_id },
    );
    if (rows.some((row) => row.deleted_at != null)
        || rows.length !== orderedIds.length
        || rows.some((row) => !orderedIds.includes(Number(row.student_id)))) {
      throw new Error("ROSTER_CHANGED_RELOAD");
    }
    const current = rows.map((row) => `${row.student_id}:${row.student_number ?? ""}`).join("|");
    if (current !== expected) throw new Error("ROSTER_CHANGED_RELOAD");
    const byStudent = new Map(rows.map((row) => [Number(row.student_id), row]));
    const changes = orderedIds.flatMap((studentId, index) => {
      const row = byStudent.get(studentId)!;
      const oldNumber = row.student_number == null ? null : Number(row.student_number);
      return oldNumber === index + 1 ? [] : [{ studentId, oldNumber, newNumber: index + 1 }];
    });
    if (changes.length) {
      await connection.execute(
        `UPDATE student_enrollments SET student_number=NULL
         WHERE classroom_id=:classroomId AND academic_year_id=:yearId AND status='กำลังศึกษา'`,
        { classroomId, yearId: classrooms[0].academic_year_id },
      );
      for (const [index, studentId] of orderedIds.entries()) {
        await connection.execute(
          `UPDATE student_enrollments SET student_number=:studentNumber
           WHERE student_id=:studentId AND classroom_id=:classroomId AND academic_year_id=:yearId`,
          { studentNumber: index + 1, studentId, classroomId, yearId: classrooms[0].academic_year_id },
        );
      }
      for (const change of changes) {
        await recordStudentNumberChange(connection, {
          ...change, academicYearId: Number(classrooms[0].academic_year_id), classroomId,
          actorUserId: admin.id, reason,
        });
      }
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
         VALUES(:actorId,'reorder_student_numbers','classrooms',:classroomId,:oldValues,:newValues,:reason)`,
        {
          actorId: admin.id, classroomId, reason,
          oldValues: JSON.stringify(rows.map((row) => ({ studentId: row.student_id, number: row.student_number }))),
          newValues: JSON.stringify(orderedIds.map((studentId, index) => ({ studentId, number: index + 1 }))),
        },
      );
    }
    await connection.commit();
    return changes.length;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function saveStudentNumbersResult(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    const changed = await saveStudentNumbers(formData);
    return { ok: true, message: changed ? `จัดเลขที่เรียบร้อย ${changed} คน` : "เลขที่ตรงตามลำดับนี้อยู่แล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

async function changeStudentPrefixes(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const ids = idsFromForm(formData.get("studentIds"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (!ids.length || !reason || reason.length > 255) throw new Error("INVALID_PREFIX_SELECTION");
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [prefixes] = await connection.execute<RowDataPacket[]>(
      `SELECT id,name_th,name_en FROM ref_prefixes WHERE name_th IN ('นาย','นางสาว')
       AND person_type IN ('all','student') AND is_active=TRUE`,
    );
    const adultPrefix = new Map(prefixes.map((row) => [String(row.name_th), { id: Number(row.id), english: row.name_en }]));
    if (!adultPrefix.get("นาย") || !adultPrefix.get("นางสาว")) throw new Error("ADULT_PREFIX_UNAVAILABLE");
    const [rows] = await connection.query<RowDataPacket[]>(
      `SELECT s.id,s.prefix,s.prefix_id,s.prefix_en,DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,
              DATE_ADD(s.birth_date, INTERVAL 15 YEAR)<=${BANGKOK_DATE_SQL} eligible
       FROM students s JOIN student_enrollments se ON se.student_id=s.id AND se.status='กำลังศึกษา'
       JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
       WHERE s.id IN (?) AND s.deleted_at IS NULL ORDER BY s.id FOR UPDATE`, [ids],
    );
    if (rows.length !== ids.length || rows.some((row) =>
      !["เด็กชาย", "เด็กหญิง"].includes(String(row.prefix)) || !row.birth_date || Number(row.eligible) !== 1
    )) throw new Error("PREFIX_CANDIDATES_CHANGED");
    for (const row of rows) {
      const nextPrefix = row.prefix === "เด็กชาย" ? "นาย" : "นางสาว";
      const next = adultPrefix.get(nextPrefix)!;
      await connection.execute(
        `UPDATE students SET prefix=:prefix,prefix_id=:prefixId,prefix_en=:prefixEn WHERE id=:studentId`,
        { prefix: nextPrefix, prefixId: next.id, prefixEn: next.english, studentId: row.id },
      );
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
         VALUES(:actorId,'update_student_prefix_at_15','students',:studentId,:oldValues,:newValues,:reason)`,
        {
          actorId: admin.id, studentId: row.id, reason,
          oldValues: JSON.stringify({ prefix: row.prefix, prefixId: row.prefix_id, prefixEn: row.prefix_en }),
          newValues: JSON.stringify({ prefix: nextPrefix, prefixId: next.id, prefixEn: next.english }),
        },
      );
    }
    await connection.commit();
    return rows.length;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function changeStudentPrefixesResult(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    const changed = await changeStudentPrefixes(formData);
    return { ok: true, message: `เปลี่ยนคำนำหน้าเรียบร้อย ${changed} คน` };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}
