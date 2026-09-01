"use server";

import type { RowDataPacket } from "mysql2";
import { revalidatePath } from "next/cache";

import { auditJson } from "@/lib/audit-policy";
import { requireRole } from "@/lib/auth";
import { withTransaction } from "@/lib/db-transaction";
import {
  optionalDecimal,
  optionalDate,
  optionalText,
  requiredPositiveInteger,
  requiredText,
} from "@/lib/form-validation";
import { normalizeDateInput } from "@/lib/school-time";
import { studentCareWriteScope } from "@/lib/student-care-access";

type ActiveYearRow = RowDataPacket & { id: number };
type CareActor = Awaited<ReturnType<typeof requireRole>>;
type SupportCaseRow = RowDataPacket & {
  academic_year_id: number;
  student_id: number;
  status: string;
};

const priorities = new Set(["low", "normal", "high", "urgent"]);
const riskLevels = new Set(["none", "low", "medium", "high"]);
const caseStatuses = new Set(["open", "in_progress", "resolved", "closed"]);

async function activeYearId(
  connection: Parameters<Parameters<typeof withTransaction>[0]>[0],
) {
  const [rows] = await connection.execute<ActiveYearRow[]>(
    `SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1`,
  );
  const id = Number(rows[0]?.id ?? 0);
  if (!id) throw new Error("ACTIVE_YEAR_REQUIRED");
  return id;
}

async function assertStudentCareAccess(
  connection: Parameters<Parameters<typeof withTransaction>[0]>[0],
  actor: CareActor,
  academicYearId: number,
  studentId: number,
) {
  const advisorJoin = studentCareWriteScope(actor.role) === "advisee"
    ? `INNER JOIN classroom_advisors ca
         ON ca.classroom_id=se.classroom_id AND ca.teacher_user_id=:actorId`
    : "";
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT s.id
     FROM students s
     INNER JOIN student_enrollments se
       ON se.student_id=s.id AND se.academic_year_id=:academicYearId
     ${advisorJoin}
     WHERE s.id=:studentId AND s.deleted_at IS NULL
     LIMIT 1`,
    { academicYearId, actorId: actor.id, studentId },
  );
  if (!rows[0]) throw new Error("STUDENT_CARE_ACCESS_DENIED");
}

export async function saveStudentHealthRecord(formData: FormData) {
  const actor = await requireRole(["admin", "teacher", "trainee"]);
  const studentId = requiredPositiveInteger(formData.get("studentId"), "STUDENT_ID");
  const termId = requiredPositiveInteger(formData.get("termId"), "TERM_ID");
  const weightKg = optionalDecimal(formData.get("weightKg"), "WEIGHT_KG", {
    min: 1,
    max: 999.99,
    maxDecimals: 2,
  });
  const heightCm = optionalDecimal(formData.get("heightCm"), "HEIGHT_CM", {
    min: 30,
    max: 999.99,
    maxDecimals: 2,
  });
  const recordedAt = optionalDate(formData.get("recordedAt"), "RECORDED_AT");
  if (weightKg === null && heightCm === null) throw new Error("HEALTH_VALUE_REQUIRED");

  await withTransaction(async (connection) => {
    const academicYearId = await activeYearId(connection);
    await assertStudentCareAccess(connection, actor, academicYearId, studentId);
    const [termRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM terms
       WHERE id=:termId AND academic_year_id=:academicYearId
       LIMIT 1`,
      { academicYearId, termId },
    );
    if (!termRows[0]) throw new Error("TERM_NOT_FOUND");
    await connection.execute(
      `INSERT INTO student_health_records
         (student_id,academic_year_id,term_id,weight_kg,height_cm,recorded_at)
       VALUES
         (:studentId,:academicYearId,:termId,:weightKg,:heightCm,
          COALESCE(:recordedAt,DATE(UTC_TIMESTAMP() + INTERVAL 7 HOUR)))
       ON DUPLICATE KEY UPDATE
         weight_kg=VALUES(weight_kg),
         height_cm=VALUES(height_cm),
         recorded_at=VALUES(recorded_at),
         deleted_at=NULL,
         deleted_by_user_id=NULL,
         delete_reason=NULL`,
      { academicYearId, heightCm, recordedAt, studentId, termId, weightKg },
    );
    await connection.execute(
      `INSERT INTO audit_logs
         (actor_user_id,action,entity_table,entity_id,new_values)
       VALUES(:actorId,'save_student_health','student_health_records',:studentId,:newValues)`,
      {
        actorId: actor.id,
        newValues: auditJson({ academicYearId, heightCm, recordedAt, studentId, termId, weightKg }),
        studentId,
      },
    );
  });

  revalidatePath("/student-care");
  revalidatePath(`/student-care/students/${studentId}`);
  revalidatePath(`/people/students/${studentId}`);
}

export async function createHomeVisitRecord(formData: FormData) {
  const actor = await requireRole(["admin", "teacher", "trainee"]);
  const studentId = requiredPositiveInteger(formData.get("studentId"), "STUDENT_ID");
  const visitDate = normalizeDateInput(String(formData.get("visitDate") ?? ""));
  const livingCondition = optionalText(formData.get("livingCondition"), "LIVING_CONDITION", 120);
  const familyNote = optionalText(formData.get("familyNote"), "FAMILY_NOTE", 5_000);
  const riskLevel = requiredText(formData.get("riskLevel"), "RISK_LEVEL", 20);
  const latitude = optionalDecimal(formData.get("latitude"), "LATITUDE", {
    min: -90,
    max: 90,
    maxDecimals: 7,
  });
  const longitude = optionalDecimal(formData.get("longitude"), "LONGITUDE", {
    min: -180,
    max: 180,
    maxDecimals: 7,
  });
  if (!visitDate || !riskLevels.has(riskLevel)) throw new Error("INVALID_HOME_VISIT");

  await withTransaction(async (connection) => {
    const academicYearId = await activeYearId(connection);
    await assertStudentCareAccess(connection, actor, academicYearId, studentId);
    const [result] = await connection.execute(
      `INSERT INTO home_visit_records
         (student_id,academic_year_id,visit_date,visitor_user_id,living_condition,
          family_note,risk_level,latitude,longitude)
       VALUES
         (:studentId,:academicYearId,:visitDate,:actorId,:livingCondition,
          :familyNote,:riskLevel,:latitude,:longitude)`,
      {
        academicYearId,
        actorId: actor.id,
        familyNote,
        latitude,
        livingCondition,
        longitude,
        riskLevel,
        studentId,
        visitDate,
      },
    );
    const recordId = "insertId" in result ? Number(result.insertId) : null;
    await connection.execute(
      `INSERT INTO audit_logs
         (actor_user_id,action,entity_table,entity_id,new_values)
       VALUES(:actorId,'create_home_visit','home_visit_records',:recordId,:newValues)`,
      {
        actorId: actor.id,
        newValues: auditJson({
          academicYearId,
          familyNote,
          latitude,
          livingCondition,
          longitude,
          riskLevel,
          studentId,
          visitDate,
        }),
        recordId,
      },
    );
  });

  revalidatePath("/student-care");
  revalidatePath(`/student-care/students/${studentId}`);
}

export async function createStudentSupportCase(formData: FormData) {
  const actor = await requireRole(["admin", "teacher", "trainee"]);
  const studentId = requiredPositiveInteger(formData.get("studentId"), "STUDENT_ID");
  const caseType = requiredText(formData.get("caseType"), "CASE_TYPE", 80);
  const priority = requiredText(formData.get("priority"), "PRIORITY", 20);
  const title = requiredText(formData.get("title"), "TITLE", 180);
  const detail = optionalText(formData.get("detail"), "DETAIL", 5_000);
  if (!priorities.has(priority)) throw new Error("INVALID_SUPPORT_CASE");

  await withTransaction(async (connection) => {
    const academicYearId = await activeYearId(connection);
    await assertStudentCareAccess(connection, actor, academicYearId, studentId);
    const [result] = await connection.execute(
      `INSERT INTO student_support_cases
         (student_id,academic_year_id,case_type,priority,status,title,detail,
          assigned_to_user_id,opened_by_user_id,opened_at)
       VALUES
         (:studentId,:academicYearId,:caseType,:priority,'open',:title,:detail,
          :actorId,:actorId,UTC_TIMESTAMP() + INTERVAL 7 HOUR)`,
      {
        academicYearId,
        actorId: actor.id,
        caseType,
        detail,
        priority,
        studentId,
        title,
      },
    );
    const caseId = "insertId" in result ? Number(result.insertId) : null;
    await connection.execute(
      `INSERT INTO audit_logs
         (actor_user_id,action,entity_table,entity_id,new_values)
       VALUES(:actorId,'create_student_support_case','student_support_cases',:caseId,:newValues)`,
      {
        actorId: actor.id,
        caseId,
        newValues: auditJson({ academicYearId, caseType, detail, priority, studentId, title }),
      },
    );
  });

  revalidatePath("/student-care");
  revalidatePath(`/student-care/students/${studentId}`);
}

export async function updateStudentSupportCaseStatus(formData: FormData) {
  const actor = await requireRole(["admin", "teacher", "trainee"]);
  const caseId = requiredPositiveInteger(formData.get("caseId"), "CASE_ID");
  const status = requiredText(formData.get("status"), "STATUS", 20);
  if (!caseStatuses.has(status)) throw new Error("INVALID_SUPPORT_CASE_STATUS");

  let studentId = 0;
  await withTransaction(async (connection) => {
    const [rows] = await connection.execute<SupportCaseRow[]>(
      `SELECT student_id,academic_year_id,status
       FROM student_support_cases
       WHERE id=:caseId AND deleted_at IS NULL
       FOR UPDATE`,
      { caseId },
    );
    const supportCase = rows[0];
    if (!supportCase) throw new Error("SUPPORT_CASE_NOT_FOUND");
    studentId = Number(supportCase.student_id);
    await assertStudentCareAccess(
      connection,
      actor,
      Number(supportCase.academic_year_id),
      studentId,
    );
    await connection.execute(
      `UPDATE student_support_cases
       SET status=:status,
           closed_at=CASE
             WHEN :status IN ('resolved','closed') THEN UTC_TIMESTAMP() + INTERVAL 7 HOUR
             ELSE NULL
           END
       WHERE id=:caseId AND deleted_at IS NULL`,
      { caseId, status },
    );
    await connection.execute(
      `INSERT INTO audit_logs
         (actor_user_id,action,entity_table,entity_id,old_values,new_values)
       VALUES(:actorId,'update_student_support_case','student_support_cases',:caseId,
              JSON_OBJECT('status',:oldStatus),JSON_OBJECT('status',:status))`,
      { actorId: actor.id, caseId, oldStatus: supportCase.status, status },
    );
  });

  revalidatePath("/student-care");
  revalidatePath(`/student-care/students/${studentId}`);
}
