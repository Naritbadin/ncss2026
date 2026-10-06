"use server";

import { createHash } from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";

import { requireRole } from "@/lib/auth";
import { auditJson } from "@/lib/audit-policy";
import { withTransaction } from "@/lib/db-transaction";
import {
  INCOMING_DOCUMENT_ATTACHMENT_MAX_FILES,
  INCOMING_DOCUMENT_ATTACHMENT_MAX_TOTAL_BYTES,
  normalizeAttachmentFilename,
  validateIncomingDocumentAttachment,
} from "@/lib/incoming-document-attachments";
import { deleteIncomingDocumentAttachment, newIncomingDocumentAttachmentKey, writeIncomingDocumentAttachment } from "@/lib/incoming-document-attachment-storage";
import { assertUploadStorageCapacity } from "@/lib/storage-health";
import { assertIncomingAttachmentQuota } from "@/lib/incoming-document-quota";
import { parseDocumentUrgency } from "@/lib/incoming-document-urgency";
import { processUploadCleanup } from "@/lib/upload-cleanup";
import { workActionFeedback } from "@/lib/work-action-feedback";
import { db } from "@/lib/db";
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

const staffRoles = ["admin", "teacher", "executive", "trainee"] as const;

async function compensateAttachments(keys: string[], actorId: number) {
  for (const key of keys) {
    try { await deleteIncomingDocumentAttachment(key); }
    catch { await db.execute(`INSERT IGNORE INTO upload_cleanup_jobs(storage_key,requested_by_user_id) VALUES(:key,:actorId)`, { key, actorId }); }
  }
}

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
    assigneeIds: uniqueIds(formData.getAll("assigneeIds")),
    documentDate: optionalDate(formData.get("documentDate"), "DOCUMENT_DATE"),
    documentNumber: optionalText(formData.get("documentNumber"), "DOCUMENT_NUMBER", 120),
    note: optionalText(formData.get("note"), "NOTE", 4_000),
    receivedOn,
    sender: optionalText(formData.get("sender"), "SENDER", 255),
    subject: requiredText(formData.get("subject"), "SUBJECT", 255),
    workGroupId: positiveId(formData.get("workGroupId"), "WORK_GROUP_ID"),
    urgency: parseDocumentUrgency(formData.get("urgency")),
  };
}

type PreparedIncomingAttachment = {
  bytes: Buffer;
  extension: string;
  mimeType: string;
  name: string;
  sha256: string;
  size: number;
};

async function prepareIncomingAttachments(formData: FormData) {
  const files = formData.getAll("attachments").filter((entry): entry is File => entry instanceof File && entry.size > 0);
  if (files.length > INCOMING_DOCUMENT_ATTACHMENT_MAX_FILES) throw new Error("ATTACHMENT_TOO_MANY_FILES");
  if (files.length) await assertUploadStorageCapacity();
  let totalBytes = 0;
  const prepared: PreparedIncomingAttachment[] = [];
  for (const file of files) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const type = validateIncomingDocumentAttachment({ bytes, name: file.name, size: file.size, type: file.type });
    totalBytes += file.size;
    if (totalBytes > INCOMING_DOCUMENT_ATTACHMENT_MAX_TOTAL_BYTES) throw new Error("ATTACHMENT_TOTAL_TOO_LARGE");
    prepared.push({
      bytes,
      extension: type.extension,
      mimeType: type.mimeType,
      name: normalizeAttachmentFilename(file.name),
      sha256: createHash("sha256").update(bytes).digest("hex"),
      size: file.size,
    });
  }
  if (prepared.length) await assertUploadStorageCapacity(totalBytes);
  return prepared;
}

function workItemData(formData: FormData) {
  const rawStartDate = optionalDate(formData.get("startDate"), "START_DATE");
  const rawEndDate = optionalDate(formData.get("endDate"), "END_DATE");
  const startTime = optionalText(formData.get("startTime"), "START_TIME", 5);
  const endTime = optionalText(formData.get("endTime"), "END_TIME", 5);
  const showOnCalendar = checked(formData, "showOnCalendar");
  const incomingDocumentId = optionalPositiveInteger(
    formData.get("incomingDocumentId"),
    "INCOMING_DOCUMENT_ID",
  );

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
  if (assigneeIds.length === 0 && !incomingDocumentId) throw new Error("WORK_ASSIGNEE_REQUIRED");

  return {
    assigneeIds,
    details: optionalText(formData.get("details"), "DETAILS", 8_000),
    endDate,
    endTime,
    incomingDocumentId,
    showOnCalendar,
    startDate: rawStartDate,
    startTime,
    title: requiredText(formData.get("title"), "TITLE", 255),
    workGroupId: positiveId(formData.get("workGroupId"), "WORK_GROUP_ID"),
  };
}

async function assertActiveWorkGroup(connection: PoolConnection, workGroupId: number, currentWorkGroupId = 0) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM work_groups
     WHERE id=:workGroupId AND (is_active=1 OR id=:currentWorkGroupId) LIMIT 1`,
    { currentWorkGroupId, workGroupId },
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
  if (!assigneeIds.length) return;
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
           AND (u.role<>'trainee' OR (t.training_starts_on<=CURRENT_DATE() AND t.training_ends_on>=CURRENT_DATE()))
         )
       )`,
    assigneeIds,
  );
  if (rows.length !== assigneeIds.length) throw new Error("ACTIVE_WORK_ASSIGNEE_REQUIRED");
}

async function incomingDocumentAssigneeIds(connection: PoolConnection, incomingDocumentId: number | null) {
  if (!incomingDocumentId) return [];
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT user_id FROM incoming_document_assignees
     WHERE incoming_document_id=:incomingDocumentId ORDER BY user_id`,
    { incomingDocumentId },
  );
  return rows.map((row) => Number(row.user_id)).filter((id) => Number.isSafeInteger(id) && id > 0);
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

async function replaceIncomingDocumentAssignees(
  connection: PoolConnection,
  incomingDocumentId: number,
  assigneeIds: number[],
  actorId: number,
) {
  await connection.execute(
    `DELETE FROM incoming_document_assignees WHERE incoming_document_id=:incomingDocumentId`,
    { incomingDocumentId },
  );
  for (const userId of assigneeIds) {
    await connection.execute(
      `INSERT INTO incoming_document_assignees(incoming_document_id,user_id,assigned_by_user_id)
       VALUES(:incomingDocumentId,:userId,:actorId)`,
      { actorId, incomingDocumentId, userId },
    );
  }
}

async function saveIncomingAttachments(
  connection: PoolConnection,
  incomingDocumentId: number,
  actorId: number,
  attachments: PreparedIncomingAttachment[],
  writtenStorageKeys: string[],
) {
  // Serialize every attachment append on the parent row, including concurrent requests.
  await connection.execute(`SELECT id FROM incoming_documents WHERE id=:incomingDocumentId FOR UPDATE`, { incomingDocumentId });
  const [existing] = await connection.execute<RowDataPacket[]>(
    `SELECT size_bytes FROM incoming_document_attachments WHERE incoming_document_id=:incomingDocumentId FOR UPDATE`,
    { incomingDocumentId },
  );
  assertIncomingAttachmentQuota({ count: existing.length, bytes: existing.reduce((sum, row) => sum + Number(row.size_bytes), 0) }, attachments.map((file) => file.size));
  for (const attachment of attachments) {
    await assertUploadStorageCapacity(attachment.size);
    const storageKey = newIncomingDocumentAttachmentKey(incomingDocumentId, attachment.extension);
    await writeIncomingDocumentAttachment(storageKey, attachment.bytes);
    writtenStorageKeys.push(storageKey);
    await connection.execute(
      `INSERT INTO incoming_document_attachments(
         incoming_document_id,storage_key,original_filename,mime_type,size_bytes,sha256,uploaded_by_user_id
       ) VALUES(:incomingDocumentId,:storageKey,:originalFilename,:mimeType,:sizeBytes,:sha256,:actorId)`,
      {
        actorId,
        incomingDocumentId,
        mimeType: attachment.mimeType,
        originalFilename: attachment.name,
        sha256: attachment.sha256,
        sizeBytes: attachment.size,
        storageKey,
      },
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
  const attachments = await prepareIncomingAttachments(formData);
  const writtenStorageKeys: string[] = [];

  let result: { id: number; receiptNumber: number; receiptYearBuddhist: number };
  try {
    result = await withTransaction(async (connection) => {
      await assertActiveWorkGroup(connection, data.workGroupId);
      await assertActiveAssignees(connection, data.assigneeIds);
      const receiptYearBuddhist = buddhistReceiptYearForDate(data.receivedOn);
      const receiptNumber = await reserveIncomingDocumentReceipt(connection, receiptYearBuddhist);
      const [insertResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO incoming_documents(
           receipt_year_buddhist,receipt_number,received_on,document_number,document_date,
           subject,sender,work_group_id,note,urgency,created_by_user_id,updated_by_user_id
         ) VALUES(
           :receiptYearBuddhist,:receiptNumber,:receivedOn,:documentNumber,:documentDate,
           :subject,:sender,:workGroupId,:note,:urgency,:actorId,:actorId
         )`,
        { ...data, actorId: actor.id, receiptNumber, receiptYearBuddhist },
      );
      const id = Number(insertResult.insertId);
      await replaceIncomingDocumentAssignees(connection, id, data.assigneeIds, actor.id);
      await saveIncomingAttachments(connection, id, actor.id, attachments, writtenStorageKeys);
      await writeAudit(connection, {
        action: "create_incoming_document",
        actorId: actor.id,
        entityId: id,
        entityTable: "incoming_documents",
        newValues: { ...data, attachments: attachments.length, receiptNumber, receiptYearBuddhist },
      });
      return { id, receiptNumber, receiptYearBuddhist };
    });
  } catch (error) {
    await compensateAttachments(writtenStorageKeys, actor.id);
    throw error;
  }

  return result;
}

export async function createIncomingDocumentAndRedirect(formData: FormData) {
  const feedback = await workActionFeedback(() => createIncomingDocument(formData), "รับหนังสือแล้ว");
  return feedback.ok ? { ...feedback, redirectTo: `/incoming-documents/${feedback.result.id}` } : feedback;
}

async function updateIncomingDocumentRecord(formData: FormData) {
  const actor = await requireIncomingDocumentManager();
  const id = positiveId(formData.get("id"), "INCOMING_DOCUMENT_ID");
  const data = incomingDocumentData(formData);
  const attachments = await prepareIncomingAttachments(formData);
  const writtenStorageKeys: string[] = [];

  try {
    await withTransaction(async (connection) => {
      const [rows] = await connection.execute<RowDataPacket[]>(
        `SELECT receipt_year_buddhist,received_on,document_number,document_date,subject,sender,work_group_id,note,urgency,
                (SELECT GROUP_CONCAT(user_id ORDER BY user_id SEPARATOR ',') FROM incoming_document_assignees WHERE incoming_document_id=:id) assignee_ids
         FROM incoming_documents WHERE id=:id LIMIT 1 FOR UPDATE`,
        { id },
      );
      if (!rows[0]) throw new Error("INCOMING_DOCUMENT_NOT_FOUND");
      await assertActiveWorkGroup(connection, data.workGroupId, Number(rows[0].work_group_id));
      const previousAssigneeIds = String(rows[0].assignee_ids ?? "").split(",").filter(Boolean).map(Number);
      await assertActiveAssignees(connection, data.assigneeIds.filter((assigneeId) => !previousAssigneeIds.includes(assigneeId)));
      if (Number(rows[0].receipt_year_buddhist) !== buddhistReceiptYearForDate(data.receivedOn)) {
        throw new Error("RECEIPT_YEAR_IMMUTABLE");
      }
      await connection.execute(
        `UPDATE incoming_documents
         SET received_on=:receivedOn,document_number=:documentNumber,document_date=:documentDate,
             subject=:subject,sender=:sender,work_group_id=:workGroupId,note=:note,urgency=:urgency,
             updated_by_user_id=:actorId
         WHERE id=:id`,
        { ...data, actorId: actor.id, id },
      );
      await replaceIncomingDocumentAssignees(connection, id, data.assigneeIds, actor.id);
      await saveIncomingAttachments(connection, id, actor.id, attachments, writtenStorageKeys);
      await writeAudit(connection, {
        action: "update_incoming_document",
        actorId: actor.id,
        entityId: id,
        entityTable: "incoming_documents",
        newValues: { ...data, attachments: attachments.length },
        oldValues: rows[0],
      });
    });
  } catch (error) {
    await compensateAttachments(writtenStorageKeys, actor.id);
    throw error;
  }

}

export async function updateIncomingDocument(formData: FormData) {
  return workActionFeedback(() => updateIncomingDocumentRecord(formData), "บันทึกการแก้ไขหนังสือเข้าแล้ว");
}

export async function deleteIncomingDocumentAdmin(formData: FormData) {
  const actor = await requireRole(["admin"]);
  const id = positiveId(formData.get("id"), "INCOMING_DOCUMENT_ID");
  const attachmentStorageKeys: string[] = [];

  await withTransaction(async (connection) => {
    const [documentRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id,receipt_year_buddhist,receipt_number,received_on,document_number,document_date,
              subject,sender,work_group_id,note,created_by_user_id,updated_by_user_id,
              created_at,updated_at
       FROM incoming_documents
       WHERE id=:id
       LIMIT 1
       FOR UPDATE`,
      { id },
    );
    const document = documentRows[0];
    if (!document) throw new Error("INCOMING_DOCUMENT_NOT_FOUND");

    const [linkedWorkRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id,title
       FROM work_items
       WHERE incoming_document_id=:id
       FOR UPDATE`,
      { id },
    );
    if (linkedWorkRows.length) throw new Error("INCOMING_DOCUMENT_HAS_WORK_ITEMS");

    const [attachmentRows] = await connection.execute<RowDataPacket[]>(
      `SELECT storage_key
       FROM incoming_document_attachments
       WHERE incoming_document_id=:id
       FOR UPDATE`,
      { id },
    );
    attachmentStorageKeys.push(
      ...attachmentRows
        .map((row) => String(row.storage_key ?? ""))
        .filter(Boolean),
    );

    await writeAudit(connection, {
      action: "admin_delete_incoming_document",
      actorId: actor.id,
      entityId: id,
      entityTable: "incoming_documents",
      oldValues: {
        ...document,
        attachmentCount: attachmentStorageKeys.length,
      },
    });
    await connection.execute(`DELETE FROM incoming_documents WHERE id=:id`, { id });
    for (const key of attachmentStorageKeys) {
      await connection.execute(`INSERT IGNORE INTO upload_cleanup_jobs(storage_key,requested_by_user_id) VALUES(:key,:actorId)`, { key, actorId: actor.id });
    }
  });

  const cleanup = attachmentStorageKeys.length ? await processUploadCleanup(attachmentStorageKeys).catch(() => ({ failed: attachmentStorageKeys.length })) : { failed: 0 };
  return { ok: true, message: "ลบรายการหนังสือแล้ว", redirectTo: cleanup.failed ? "/incoming-documents?cleanup=pending" : "/incoming-documents?deleted=1" };
}

export async function retryUploadCleanup() {
  await requireRole(["admin"]);
  const result = await processUploadCleanup();
  return { ok: result.failed === 0, message: result.failed ? "ยังลบไฟล์บางรายการไม่ได้ กรุณาตรวจสิทธิ์โฟลเดอร์และพื้นที่ VPS แล้วลองอีกครั้ง" : "ตรวจและลบไฟล์ที่ค้างในรอบนี้แล้ว" };
}

export async function setWorkGroupMembers(formData: FormData) {
  const actor = await requireRole(["admin"]);
  const workGroupId = positiveId(formData.get("workGroupId"), "WORK_GROUP_ID");
  const assigneeIds = uniqueIds(formData.getAll("assigneeIds"));
  await withTransaction(async (connection) => {
    const [groups] = await connection.execute<RowDataPacket[]>(`SELECT id FROM work_groups WHERE id=:workGroupId FOR UPDATE`, { workGroupId });
    if (!groups.length) throw new Error("WORK_GROUP_NOT_FOUND");
    await assertActiveAssignees(connection, assigneeIds);
    const [previous] = await connection.execute<RowDataPacket[]>(`SELECT user_id FROM work_group_members WHERE work_group_id=:workGroupId FOR UPDATE`, { workGroupId });
    await connection.execute(`DELETE FROM work_group_members WHERE work_group_id=:workGroupId`, { workGroupId });
    for (const userId of assigneeIds) await connection.execute(`INSERT INTO work_group_members(work_group_id,user_id,assigned_by_user_id) VALUES(:workGroupId,:userId,:actorId)`, { workGroupId, userId, actorId: actor.id });
    await writeAudit(connection, { action: "update_work_group_members", actorId: actor.id, entityTable: "work_groups", entityId: workGroupId, oldValues: previous.map((row) => row.user_id), newValues: assigneeIds });
  });
}

export async function createWorkItem(formData: FormData) {
  const actor = await requireWorkItemManager();
  const data = workItemData(formData);

  const id = await withTransaction(async (connection) => {
    await assertActiveWorkGroup(connection, data.workGroupId);
    await assertIncomingDocument(connection, data.incomingDocumentId);
    const assigneeIds = data.assigneeIds.length
      ? data.assigneeIds
      : await incomingDocumentAssigneeIds(connection, data.incomingDocumentId);
    if (!assigneeIds.length) throw new Error("WORK_ASSIGNEE_REQUIRED");
    await assertActiveAssignees(connection, assigneeIds);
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
    await replaceAssignees(connection, result.insertId, assigneeIds, actor.id);
    await writeAudit(connection, {
      action: "create_work_item",
      actorId: actor.id,
      entityId: result.insertId,
      entityTable: "work_items",
      newValues: { ...data, assigneeIds },
    });
    return result.insertId;
  });

  return { id };
}

export async function createWorkItemAndRedirect(formData: FormData) {
  const feedback = await workActionFeedback(() => createWorkItem(formData), "เพิ่มงานแล้ว");
  return feedback.ok ? { ...feedback, redirectTo: `/work/${feedback.result.id}` } : feedback;
}

async function updateWorkItemRecord(formData: FormData) {
  const actor = await requireWorkItemManager();
  const id = positiveId(formData.get("id"), "WORK_ITEM_ID");
  const data = workItemData(formData);

  await withTransaction(async (connection) => {
    await assertIncomingDocument(connection, data.incomingDocumentId);
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT incoming_document_id,work_group_id,title,details,starts_on,ends_on,start_time,end_time,
              show_on_calendar,status,is_hidden
       FROM work_items WHERE id=:id LIMIT 1 FOR UPDATE`,
      { id },
    );
    if (!rows[0]) throw new Error("WORK_ITEM_NOT_FOUND");
    await assertActiveWorkGroup(connection, data.workGroupId, Number(rows[0].work_group_id));
    const assigneeIds = data.assigneeIds.length
      ? data.assigneeIds
      : await incomingDocumentAssigneeIds(connection, data.incomingDocumentId);
    if (!assigneeIds.length) throw new Error("WORK_ASSIGNEE_REQUIRED");
    const [assigneeRows] = await connection.execute<RowDataPacket[]>(
      `SELECT user_id FROM work_item_assignees WHERE work_item_id=:id ORDER BY user_id FOR UPDATE`,
      { id },
    );
    const previousAssigneeIds = assigneeRows.map((row) => Number(row.user_id));
    await assertActiveAssignees(connection, assigneeIds.filter((assigneeId) => !previousAssigneeIds.includes(assigneeId)));
    await connection.execute(
      `UPDATE work_items
       SET incoming_document_id=:incomingDocumentId,work_group_id=:workGroupId,title=:title,
           details=:details,starts_on=:startDate,ends_on=:endDate,start_time=:startTime,
           end_time=:endTime,show_on_calendar=:showOnCalendar,updated_by_user_id=:actorId
       WHERE id=:id`,
      { ...data, actorId: actor.id, id },
    );
    await replaceAssignees(connection, id, assigneeIds, actor.id);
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

}

export async function updateWorkItem(formData: FormData) {
  return workActionFeedback(() => updateWorkItemRecord(formData), "บันทึกการแก้ไขงานแล้ว");
}

export async function deleteWorkItemAdmin(formData: FormData) {
  const actor = await requireRole(["admin"]);
  const id = positiveId(formData.get("id"), "WORK_ITEM_ID");

  await withTransaction(async (connection) => {
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT id,incoming_document_id,work_group_id,title,details,starts_on,ends_on,
              start_time,end_time,status,show_on_calendar,is_hidden,completed_at,
              completed_by_user_id,hidden_at,hidden_by_user_id,created_by_user_id,
              updated_by_user_id,created_at,updated_at
       FROM work_items
       WHERE id=:id
       LIMIT 1
       FOR UPDATE`,
      { id },
    );
    const item = rows[0];
    if (!item) throw new Error("WORK_ITEM_NOT_FOUND");

    const [assigneeRows] = await connection.execute<RowDataPacket[]>(
      `SELECT user_id
       FROM work_item_assignees
       WHERE work_item_id=:id
       ORDER BY user_id
       FOR UPDATE`,
      { id },
    );
    await writeAudit(connection, {
      action: "admin_delete_work_item",
      actorId: actor.id,
      entityId: id,
      entityTable: "work_items",
      oldValues: {
        ...item,
        assigneeIds: assigneeRows.map((row) => Number(row.user_id)),
      },
    });
    await connection.execute(`DELETE FROM work_items WHERE id=:id`, { id });
  });

  return { ok: true, message: "ลบงานแล้ว", redirectTo: "/work" };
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

}

export async function completeWorkItem(formData: FormData) {
  const actor = await requireWorkItemManager();
  const id = positiveId(formData.get("id"), "WORK_ITEM_ID");
  const hideAfterCompletion = checked(formData, "hideAfterCompletion");

  await withTransaction(async (connection) => {
    const statusResult = await persistWorkItemStatus(connection, id, "completed", actor.id);
    if (statusResult.changed) {
      await writeAudit(connection, {
        action: "update_work_item_status",
        actorId: actor.id,
        entityId: id,
        entityTable: "work_items",
        newValues: { status: "completed" },
        oldValues: { status: statusResult.previousStatus },
      });
    }
    if (hideAfterCompletion) {
      const hiddenResult = await persistWorkItemHidden(connection, id, true, actor.id);
      if (hiddenResult.changed) {
        await writeAudit(connection, {
          action: "hide_work_item",
          actorId: actor.id,
          entityId: id,
          entityTable: "work_items",
          newValues: { isHidden: true },
          oldValues: { isHidden: hiddenResult.previouslyHidden },
        });
      }
    }
  });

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

}
