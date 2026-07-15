"use server";

import type { RowDataPacket } from "mysql2";
import { revalidatePath } from "next/cache";

import { auditJson } from "@/lib/audit-policy";
import { requireRole } from "@/lib/auth";
import { withTransaction } from "@/lib/db-transaction";
import {
  optionalDate,
  optionalDecimal,
  optionalPositiveInteger,
  optionalText,
  requiredPositiveInteger,
  requiredText,
} from "@/lib/form-validation";
import {
  isStudentCareRecordType,
  type StudentCareRecordType,
} from "@/lib/student-care-admin";

type CareRecordRow = RowDataPacket & {
  academic_year_id: number;
  deleted_at: Date | null;
  student_id: number;
  [key: string]: unknown;
};

const priorities = new Set(["low", "normal", "high", "urgent"]);
const riskLevels = new Set(["none", "low", "medium", "high"]);
const caseStatuses = new Set(["open", "in_progress", "resolved", "closed"]);
const recordTables: Record<StudentCareRecordType, string> = {
  case: "student_support_cases",
  health: "student_health_records",
  "home-visit": "home_visit_records",
};

function recordIdentity(formData: FormData) {
  const type = String(formData.get("recordType") ?? "");
  if (!isStudentCareRecordType(type)) throw new Error("INVALID_STUDENT_CARE_RECORD_TYPE");
  return {
    recordId: requiredPositiveInteger(formData.get("recordId"), "RECORD_ID"),
    type,
  };
}

async function lockedRecord(
  connection: Parameters<Parameters<typeof withTransaction>[0]>[0],
  type: StudentCareRecordType,
  recordId: number,
) {
  const [rows] = await connection.execute<CareRecordRow[]>(
    `SELECT * FROM ${recordTables[type]} WHERE id=:recordId FOR UPDATE`,
    { recordId },
  );
  const record = rows[0];
  if (!record) throw new Error("STUDENT_CARE_RECORD_NOT_FOUND");
  return record;
}

function revalidateStudentCare(type: StudentCareRecordType, recordId: number, studentId: number) {
  revalidatePath("/admin/student-care");
  revalidatePath(`/admin/student-care/${type}/${recordId}`);
  revalidatePath("/student-care");
  revalidatePath(`/student-care/students/${studentId}`);
  revalidatePath(`/people/students/${studentId}`);
}

async function writeAudit(
  connection: Parameters<Parameters<typeof withTransaction>[0]>[0],
  values: {
    action: string;
    actorId: number;
    entityId: number;
    entityTable: string;
    newValues?: unknown;
    oldValues?: unknown;
  },
) {
  await connection.execute(
    `INSERT INTO audit_logs
       (actor_user_id,action,entity_table,entity_id,old_values,new_values)
     VALUES(:actorId,:action,:entityTable,:entityId,:oldValues,:newValues)`,
    {
      ...values,
      newValues: values.newValues === undefined ? null : auditJson(values.newValues),
      oldValues: values.oldValues === undefined ? null : auditJson(values.oldValues),
    },
  );
}

export async function updateStudentHealthRecordAdmin(formData: FormData) {
  const actor = await requireRole(["admin"]);
  const recordId = requiredPositiveInteger(formData.get("recordId"), "RECORD_ID");
  const termId = requiredPositiveInteger(formData.get("termId"), "TERM_ID");
  const weightKg = optionalDecimal(formData.get("weightKg"), "WEIGHT_KG", {
    max: 999.99,
    maxDecimals: 2,
    min: 1,
  });
  const heightCm = optionalDecimal(formData.get("heightCm"), "HEIGHT_CM", {
    max: 999.99,
    maxDecimals: 2,
    min: 30,
  });
  const recordedAt = optionalDate(formData.get("recordedAt"), "RECORDED_AT");
  const reason = requiredText(formData.get("editReason"), "EDIT_REASON", 255);
  if (!recordedAt || (weightKg === null && heightCm === null)) throw new Error("INVALID_HEALTH_RECORD");

  let studentId = 0;
  await withTransaction(async (connection) => {
    const oldRecord = await lockedRecord(connection, "health", recordId);
    if (oldRecord.deleted_at) throw new Error("STUDENT_CARE_RECORD_DELETED");
    studentId = Number(oldRecord.student_id);
    const [termRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM terms WHERE id=:termId AND academic_year_id=:academicYearId LIMIT 1`,
      { academicYearId: oldRecord.academic_year_id, termId },
    );
    if (!termRows[0]) throw new Error("TERM_NOT_FOUND");
    const next = { heightCm, reason, recordedAt, termId, weightKg };
    await connection.execute(
      `UPDATE student_health_records
       SET term_id=:termId,weight_kg=:weightKg,height_cm=:heightCm,recorded_at=:recordedAt
       WHERE id=:recordId AND deleted_at IS NULL`,
      { heightCm, recordedAt, recordId, termId, weightKg },
    );
    await writeAudit(connection, {
      action: "admin_update_student_health",
      actorId: actor.id,
      entityId: recordId,
      entityTable: "student_health_records",
      newValues: next,
      oldValues: oldRecord,
    });
  });
  revalidateStudentCare("health", recordId, studentId);
}

export async function updateHomeVisitRecordAdmin(formData: FormData) {
  const actor = await requireRole(["admin"]);
  const recordId = requiredPositiveInteger(formData.get("recordId"), "RECORD_ID");
  const visitDate = optionalDate(formData.get("visitDate"), "VISIT_DATE");
  const livingCondition = optionalText(formData.get("livingCondition"), "LIVING_CONDITION", 120);
  const familyNote = optionalText(formData.get("familyNote"), "FAMILY_NOTE", 5_000);
  const riskLevel = requiredText(formData.get("riskLevel"), "RISK_LEVEL", 20);
  const latitude = optionalDecimal(formData.get("latitude"), "LATITUDE", { max: 90, maxDecimals: 7, min: -90 });
  const longitude = optionalDecimal(formData.get("longitude"), "LONGITUDE", { max: 180, maxDecimals: 7, min: -180 });
  const reason = requiredText(formData.get("editReason"), "EDIT_REASON", 255);
  if (!visitDate || !riskLevels.has(riskLevel)) throw new Error("INVALID_HOME_VISIT");

  let studentId = 0;
  await withTransaction(async (connection) => {
    const oldRecord = await lockedRecord(connection, "home-visit", recordId);
    if (oldRecord.deleted_at) throw new Error("STUDENT_CARE_RECORD_DELETED");
    studentId = Number(oldRecord.student_id);
    const next = { familyNote, latitude, livingCondition, longitude, reason, riskLevel, visitDate };
    await connection.execute(
      `UPDATE home_visit_records
       SET visit_date=:visitDate,living_condition=:livingCondition,family_note=:familyNote,
           risk_level=:riskLevel,latitude=:latitude,longitude=:longitude
       WHERE id=:recordId AND deleted_at IS NULL`,
      { familyNote, latitude, livingCondition, longitude, recordId, riskLevel, visitDate },
    );
    await writeAudit(connection, {
      action: "admin_update_home_visit",
      actorId: actor.id,
      entityId: recordId,
      entityTable: "home_visit_records",
      newValues: next,
      oldValues: oldRecord,
    });
  });
  revalidateStudentCare("home-visit", recordId, studentId);
}

export async function updateStudentSupportCaseAdmin(formData: FormData) {
  const actor = await requireRole(["admin"]);
  const recordId = requiredPositiveInteger(formData.get("recordId"), "RECORD_ID");
  const caseType = requiredText(formData.get("caseType"), "CASE_TYPE", 80);
  const priority = requiredText(formData.get("priority"), "PRIORITY", 20);
  const status = requiredText(formData.get("status"), "STATUS", 20);
  const title = requiredText(formData.get("title"), "TITLE", 180);
  const detail = optionalText(formData.get("detail"), "DETAIL", 5_000);
  const assignedToUserId = optionalPositiveInteger(formData.get("assignedToUserId"), "ASSIGNED_TO_USER_ID");
  const reason = requiredText(formData.get("editReason"), "EDIT_REASON", 255);
  if (!priorities.has(priority) || !caseStatuses.has(status)) throw new Error("INVALID_SUPPORT_CASE");

  let studentId = 0;
  await withTransaction(async (connection) => {
    const oldRecord = await lockedRecord(connection, "case", recordId);
    if (oldRecord.deleted_at) throw new Error("STUDENT_CARE_RECORD_DELETED");
    studentId = Number(oldRecord.student_id);
    if (assignedToUserId) {
      const [assigneeRows] = await connection.execute<RowDataPacket[]>(
        `SELECT id FROM users WHERE id=:assignedToUserId AND deleted_at IS NULL LIMIT 1`,
        { assignedToUserId },
      );
      if (!assigneeRows[0]) throw new Error("ASSIGNEE_NOT_FOUND");
    }
    const next = { assignedToUserId, caseType, detail, priority, reason, status, title };
    await connection.execute(
      `UPDATE student_support_cases
       SET case_type=:caseType,priority=:priority,status=:status,title=:title,detail=:detail,
           assigned_to_user_id=:assignedToUserId,
           closed_at=CASE WHEN :status IN ('resolved','closed')
                          THEN COALESCE(closed_at,UTC_TIMESTAMP() + INTERVAL 7 HOUR)
                          ELSE NULL END
       WHERE id=:recordId AND deleted_at IS NULL`,
      { assignedToUserId, caseType, detail, priority, recordId, status, title },
    );
    await writeAudit(connection, {
      action: "admin_update_student_support_case",
      actorId: actor.id,
      entityId: recordId,
      entityTable: "student_support_cases",
      newValues: next,
      oldValues: oldRecord,
    });
  });
  revalidateStudentCare("case", recordId, studentId);
}

export async function deleteStudentCareRecordAdmin(formData: FormData) {
  const actor = await requireRole(["admin"]);
  const { recordId, type } = recordIdentity(formData);
  const reason = requiredText(formData.get("deleteReason"), "DELETE_REASON", 255);
  let studentId = 0;

  await withTransaction(async (connection) => {
    const oldRecord = await lockedRecord(connection, type, recordId);
    if (oldRecord.deleted_at) throw new Error("STUDENT_CARE_RECORD_ALREADY_DELETED");
    studentId = Number(oldRecord.student_id);
    await connection.execute(
      `UPDATE ${recordTables[type]}
       SET deleted_at=UTC_TIMESTAMP() + INTERVAL 7 HOUR,
           deleted_by_user_id=:actorId,delete_reason=:reason
       WHERE id=:recordId AND deleted_at IS NULL`,
      { actorId: actor.id, reason, recordId },
    );
    await writeAudit(connection, {
      action: `admin_delete_student_care_${type}`,
      actorId: actor.id,
      entityId: recordId,
      entityTable: recordTables[type],
      newValues: { deleted: true, reason },
      oldValues: oldRecord,
    });
  });
  revalidateStudentCare(type, recordId, studentId);
}

export async function restoreStudentCareRecordAdmin(formData: FormData) {
  const actor = await requireRole(["admin"]);
  const { recordId, type } = recordIdentity(formData);
  const reason = requiredText(formData.get("restoreReason"), "RESTORE_REASON", 255);
  let studentId = 0;

  await withTransaction(async (connection) => {
    const oldRecord = await lockedRecord(connection, type, recordId);
    if (!oldRecord.deleted_at) throw new Error("STUDENT_CARE_RECORD_NOT_DELETED");
    studentId = Number(oldRecord.student_id);
    await connection.execute(
      `UPDATE ${recordTables[type]}
       SET deleted_at=NULL,deleted_by_user_id=NULL,delete_reason=NULL
       WHERE id=:recordId AND deleted_at IS NOT NULL`,
      { recordId },
    );
    await writeAudit(connection, {
      action: `admin_restore_student_care_${type}`,
      actorId: actor.id,
      entityId: recordId,
      entityTable: recordTables[type],
      newValues: { deleted: false, reason },
      oldValues: oldRecord,
    });
  });
  revalidateStudentCare(type, recordId, studentId);
}
