"use server";

import { revalidatePath } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";

import { requireRole } from "@/lib/auth";
import { auditJson } from "@/lib/audit-policy";
import { withTransaction } from "@/lib/db-transaction";
import {
  optionalDate,
  optionalPositiveInteger,
  optionalText,
  requiredPositiveInteger,
  requiredText,
} from "@/lib/form-validation";
import {
  buddhistReceiptYearForDate,
  reserveIncomingDocumentReceipt,
} from "@/lib/incoming-document-receipts";
import {
  canManageIncomingDocuments,
  canManageWorkItems,
  type WorkItemStatus,
  validateWorkSchedule,
  workItemStatuses,
} from "@/lib/work-management";
import {
  persistWorkItemHidden,
  persistWorkItemStatus,
} from "@/lib/work-item-mutations";

const pathsToRefresh = ["/admin", "/executive", "/calendar", "/work"];
const staffRoles = ["admin", "teacher", "executive", "trainee"] as const;

async function requireIncomingDocumentManager() {
  const actor = await requireRole([...staffRoles]);
  if (!canManageIncomingDocuments(actor.role)) {
    throw new Error("INCOMING_DOCUMENT_ACCESS_DENIED");
  }
  return actor;
}

async function requireWorkItemManager() {
  const actor = await requireRole([...staffRoles]);
  if (!canManageWorkItems(actor.role)) throw new Error("WORK_ITEM_ACCESS_DENIED");
  return actor;
}

function refreshWorkSurfaces() {
  for (const path of pathsToRefresh) revalidatePath(path);
}

function checked(formData: FormData, name: string) {
  return formData.get(name) === "on";
}

function positiveId(value: FormDataEntryValue | null, field: string) {
  return requiredPositiveInteger(value, field);
}

function uniqueIds(values: FormDataEntryValue[]) {
  const ids = values.map((value) => requiredPositiveInteger(value, "ASSIGNEE_ID"));
  return [...new Set(ids)];
}

function incomingDocumentData(formData: FormData) {
  const receivedOn = optionalDate(formData.get("receivedOn"), "RECEIVED_ON");
  if (!receivedOn) throw new Error("INVALID_RECEIVED_ON");

  return {
    documentDate: optionalDate(formData.get("documentDate"), "DOCUMENT_DATE"),
    documentNumber: optionalText(formData.get("documentNumber"), "DOCUMENT_NUMBER", 120),
    note: optionalText(formData.get("note"), "NOTE", 4_000),
    receivedOn,
    sender: optionalText(formData.get("sender"), "SENDER", 255),
    subject: requiredText(formData.get("subject"), "SUBJECT", 255),
    workGroupId: positiveId(formData.get("workGroupId"), "WORK_GROUP_ID"),
  };
}

function workItemData(formData: FormData) {
  const rawStartDate = optionalDate(formData.get("startDate"), "START_DATE");
  const rawEndDate = optionalDate(formData.get("endDate"), "END_DATE");
  const startTime = optionalText(formData.get("startTime"), "START_TIME", 5);
  const endTime = optionalText(formData.get("endTime"), "END_TIME", 5);
  const showOnCalendar = checked(formData, "showOnCalendar");

  if (!rawStartDate) {
    if (rawEndDate || startTime || endTime || showOnCalendar) {
      throw new Error("WORK_DATE_REQUIRED");
    }
  }

  const endDate = rawStartDate ? (rawEndDate ?? rawStartDate) : null;
  if (rawStartDate && endDate) {
    validateWorkSchedule({ endDate, endTime, startDate: rawStartDate, startTime });
  }

  const assigneeIds = uniqueIds(formData.getAll("assigneeIds"));
  if (assigneeIds.length === 0) throw new Error("WORK_ASSIGNEE_REQUIRED");

  return {
    assigneeIds,
    details: optionalText(formData.get("details"), "DETAILS", 8_000),
    endDate,
    endTime,
    incomingDocumentId: optionalPositiveInteger(
      formData.get("incomingDocumentId"),
      "INCOMING_DOCUMENT_ID",
    ),
    showOnCalendar,
    startDate: rawStartDate,
    startTime,
    title: requiredText(formData.get("title"), "TITLE", 255),
    workGroupId: positiveId(formData.get("workGroupId"), "WORK_GROUP_ID"),
  };
}

async function assertActiveWorkGroup(connection: PoolConnection, workGroupId: number) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM work_groups WHERE id=:workGroupId AND is_active=1 LIMIT 1`,
    { workGroupId },
  );
  if (!rows[0]) throw new Error("ACTIVE_WORK_GROUP_REQUIRED");
}

async function assertIncomingDocument(
  connection: PoolConnection,
  incomingDocumentId: number | null,
) {
  if (!incomingDocumentId) return;
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM incoming_documents WHERE id=:incomingDocumentId LIMIT 1`,
    { incomingDocumentId },
  );
  if (!rows[0]) throw new Error("INCOMING_DOCUMENT_NOT_FOUND");
}

async function assertActiveAssignees(connection: PoolConnection, assigneeIds: number[]) {
  const placeholders = assigneeIds.map(() => "?").join(",");
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT u.id
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
     WHERE u.id IN (${placeholders})
       AND u.deleted_at IS NULL
       AND (
         u.role IN ('admin','executive')
         OR (
           u.role IN ('teacher','trainee')
           AND t.id IS NOT NULL
           AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
         )
       )`,
    assigneeIds,
  );
  if (rows.length !== assigneeIds.length) throw new Error("ACTIVE_WORK_ASSIGNEE_REQUIRED");
}

async function replaceAssignees(
  connection: PoolConnection,
  workItemId: number,
  assigneeIds: number[],
  actorId: number,
) {
  await connection.execute(`DELETE FROM work_item_assignees WHERE work_item_id=:workItemId`, {
    workItemId,
  });
  for (const userId of assigneeIds) {
    await connection.execute(
      `INSERT INTO work_item_assignees(work_item_id,user_id,assigned_by_user_id)
       VALUES(:workItemId,:userId,:actorId)`,
      { actorId, userId, workItemId },
    );
  }
}

async function writeAudit(
  connection: PoolConnection,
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
    `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values)
     VALUES(:actorId,:action,:entityTable,:entityId,:oldValues,:newValues)`,
    {
      ...values,
      newValues: values.newValues === undefined ? null : auditJson(values.newValues),
      oldValues: values.oldValues === undefined ? null : auditJson(values.oldValues),
    },
  );
}

export async function createIncomingDocument(formData: FormData) {
  const actor = await requireIncomingDocumentManager();
  const data = incomingDocumentData(formData);

  const result = await withTransaction(async (connection) => {
    await assertActiveWorkGroup(connection, data.workGroupId);
    const receiptYearBuddhist = buddhistReceiptYearForDate(data.receivedOn);
    const receiptNumber = await reserveIncomingDocumentReceipt(connection, receiptYearBuddhist);
    const [insertResult] = await connection.execute<ResultSetHeader>(
      `INSERT INTO incoming_documents(
         receipt_year_buddhist,receipt_number,received_on,document_number,document_date,
         subject,sender,work_group_id,note,created_by_user_id,updated_by_user_id
       ) VALUES(
         :receiptYearBuddhist,:receiptNumber,:receivedOn,:documentNumber,:documentDate,
         :subject,:sender,:workGroupId,:note,:actorId,:actorId
       )`,
      { ...data, actorId: actor.id, receiptNumber, receiptYearBuddhist },
    );
    await writeAudit(connection, {
      action: "create_incoming_document",
      actorId: actor.id,
      entityId: insertResult.insertId,
      entityTable: "incoming_documents",
      newValues: { ...data, receiptNumber, receiptYearBuddhist },
    });
    return { id: insertResult.insertId, receiptNumber, receiptYearBuddhist };
  });

  refreshWorkSurfaces();
  return result;
}

export async function updateIncomingDocument(formData: FormData) {
  const actor = await requireIncomingDocumentManager();
  const id = positiveId(formData.get("id"), "INCOMING_DOCUMENT_ID");
  const data = incomingDocumentData(formData);

  await withTransaction(async (connection) => {
    await assertActiveWorkGroup(connection, data.workGroupId);
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT receipt_year_buddhist,received_on,document_number,document_date,subject,sender,work_group_id,note
       FROM incoming_documents WHERE id=:id LIMIT 1 FOR UPDATE`,
      { id },
    );
    if (!rows[0]) throw new Error("INCOMING_DOCUMENT_NOT_FOUND");
    if (Number(rows[0].receipt_year_buddhist) !== buddhistReceiptYearForDate(data.receivedOn)) {
      throw new Error("RECEIPT_YEAR_IMMUTABLE");
    }
    await connection.execute(
      `UPDATE incoming_documents
       SET received_on=:receivedOn,document_number=:documentNumber,document_date=:documentDate,
           subject=:subject,sender=:sender,work_group_id=:workGroupId,note=:note,
           updated_by_user_id=:actorId
       WHERE id=:id`,
      { ...data, actorId: actor.id, id },
    );
    await writeAudit(connection, {
      action: "update_incoming_document",
      actorId: actor.id,
      entityId: id,
      entityTable: "incoming_documents",
      newValues: data,
      oldValues: rows[0],
    });
  });

  refreshWorkSurfaces();
}

export async function createWorkItem(formData: FormData) {
  const actor = await requireWorkItemManager();
  const data = workItemData(formData);

  const id = await withTransaction(async (connection) => {
    await assertActiveWorkGroup(connection, data.workGroupId);
    await assertIncomingDocument(connection, data.incomingDocumentId);
    await assertActiveAssignees(connection, data.assigneeIds);
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO work_items(
         incoming_document_id,work_group_id,title,details,starts_on,ends_on,start_time,end_time,
         show_on_calendar,created_by_user_id,updated_by_user_id
       ) VALUES(
         :incomingDocumentId,:workGroupId,:title,:details,:startDate,:endDate,:startTime,:endTime,
         :showOnCalendar,:actorId,:actorId
       )`,
      { ...data, actorId: actor.id },
    );
    await replaceAssignees(connection, result.insertId, data.assigneeIds, actor.id);
    await writeAudit(connection, {
      action: "create_work_item",
      actorId: actor.id,
      entityId: result.insertId,
      entityTable: "work_items",
      newValues: data,
    });
    return result.insertId;
  });

  refreshWorkSurfaces();
  return { id };
}

export async function updateWorkItem(formData: FormData) {
  const actor = await requireWorkItemManager();
  const id = positiveId(formData.get("id"), "WORK_ITEM_ID");
  const data = workItemData(formData);

  await withTransaction(async (connection) => {
    await assertActiveWorkGroup(connection, data.workGroupId);
    await assertIncomingDocument(connection, data.incomingDocumentId);
    await assertActiveAssignees(connection, data.assigneeIds);
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT incoming_document_id,work_group_id,title,details,starts_on,ends_on,start_time,end_time,
              show_on_calendar,status,is_hidden
       FROM work_items WHERE id=:id LIMIT 1 FOR UPDATE`,
      { id },
    );
    if (!rows[0]) throw new Error("WORK_ITEM_NOT_FOUND");
    const [assigneeRows] = await connection.execute<RowDataPacket[]>(
      `SELECT user_id FROM work_item_assignees WHERE work_item_id=:id ORDER BY user_id FOR UPDATE`,
      { id },
    );
    await connection.execute(
      `UPDATE work_items
       SET incoming_document_id=:incomingDocumentId,work_group_id=:workGroupId,title=:title,
           details=:details,starts_on=:startDate,ends_on=:endDate,start_time=:startTime,
           end_time=:endTime,show_on_calendar=:showOnCalendar,updated_by_user_id=:actorId
       WHERE id=:id`,
      { ...data, actorId: actor.id, id },
    );
    await replaceAssignees(connection, id, data.assigneeIds, actor.id);
    await writeAudit(connection, {
      action: "update_work_item",
      actorId: actor.id,
      entityId: id,
      entityTable: "work_items",
      newValues: data,
      oldValues: {
        ...rows[0],
        assigneeIds: assigneeRows.map((row) => Number(row.user_id)),
      },
    });
  });

  refreshWorkSurfaces();
}

export async function setWorkItemStatus(formData: FormData) {
  const actor = await requireWorkItemManager();
  const id = positiveId(formData.get("id"), "WORK_ITEM_ID");
  const status = requiredText(formData.get("status"), "WORK_STATUS", 20) as WorkItemStatus;
  if (!workItemStatuses.includes(status)) throw new Error("INVALID_WORK_STATUS");

  await withTransaction(async (connection) => {
    const result = await persistWorkItemStatus(connection, id, status, actor.id);
    if (!result.changed) return;
    await writeAudit(connection, {
      action: "update_work_item_status",
      actorId: actor.id,
      entityId: id,
      entityTable: "work_items",
      newValues: { status },
      oldValues: { status: result.previousStatus },
    });
  });

  refreshWorkSurfaces();
}

export async function setWorkItemHidden(formData: FormData) {
  const actor = await requireWorkItemManager();
  const id = positiveId(formData.get("id"), "WORK_ITEM_ID");
  const isHidden = checked(formData, "isHidden");

  await withTransaction(async (connection) => {
    const result = await persistWorkItemHidden(connection, id, isHidden, actor.id);
    if (!result.changed) return;
    await writeAudit(connection, {
      action: isHidden ? "hide_work_item" : "restore_work_item",
      actorId: actor.id,
      entityId: id,
      entityTable: "work_items",
      newValues: { isHidden },
      oldValues: { isHidden: result.previouslyHidden },
    });
  });

  refreshWorkSurfaces();
}
