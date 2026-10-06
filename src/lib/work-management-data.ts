import type { RowDataPacket } from "mysql2";

import { db } from "@/lib/db";
import { documentReadScope, workReadScope } from "@/lib/work-access-sql";
import type { IncomingDocumentUrgency } from "@/lib/incoming-document-urgency";
import type { StaffSystemRole } from "@/lib/staff-role";
import type { IncomingDocumentFilters, WorkDirectoryFilters } from "@/lib/work-directory";

export type WorkGroupOption = RowDataPacket & {
  id: number;
  name: string;
  is_active?: number;
};

export type StaffOption = RowDataPacket & {
  id: number;
  is_active?: number;
  label: string;
};

export type IncomingDocumentOption = RowDataPacket & {
  id: number;
  label: string;
};

export type WorkItemRow = RowDataPacket & {
  total_count?: number;
  assignee_ids: string | null;
  assignee_names: string | null;
  details: string | null;
  document_number: string | null;
  end_date: string | null;
  end_time: string | null;
  group_name: string;
  work_group_id: number;
  id: number;
  incoming_document_id: number | null;
  is_hidden: number;
  receipt_number: number | null;
  receipt_year_buddhist: number | null;
  show_on_calendar: number;
  start_date: string | null;
  start_time: string | null;
  status: "in_progress" | "completed";
  title: string;
  updated_at: string;
};

export type IncomingDocumentRow = RowDataPacket & {
  total_count?: number;
  urgency: IncomingDocumentUrgency;
  assigneeIdList?: number[];
  assignee_ids: string | null;
  assignee_names: string | null;
  document_date: string | null;
  document_number: string | null;
  group_name: string;
  work_group_id: number;
  id: number;
  note: string | null;
  receipt_number: number;
  receipt_year_buddhist: number;
  received_on: string;
  sender: string | null;
  subject: string;
  work_count: number;
};

export type IncomingDocumentAttachmentRow = RowDataPacket & {
  created_at: string;
  id: number;
  mime_type: string;
  original_filename: string;
  sha256: string;
  size_bytes: number;
  storage_key: string;
};

export type WorkFormOptions = {
  assignees: StaffOption[];
  incomingDocuments: IncomingDocumentOption[];
  workGroups: WorkGroupOption[];
};

function workVisibility(role: StaffSystemRole, archive: boolean, includeHidden: boolean) {
  const roleScope = workReadScope(role);
  const surfaceScope = includeHidden || archive
    ? ""
    : "w.is_hidden=0";
  return [surfaceScope, roleScope].filter(Boolean);
}

export async function getWorkItems(options: {
  actorId: number;
  archive?: boolean;
  filters: WorkDirectoryFilters;
  includeHidden?: boolean;
  incomingDocumentId?: number;
  role: StaffSystemRole;
  page?: number;
}) {
  const { actorId, archive = false, filters, includeHidden = false, incomingDocumentId, role } = options;
  const conditions = [
    ...workVisibility(role, archive, includeHidden),
    incomingDocumentId ? "w.incoming_document_id=:incomingDocumentId" : "",
    filters.status === "all" ? "" : "w.status=:status",
    filters.groupId ? "w.work_group_id=:groupId" : "",
    filters.assigneeId
      ? "EXISTS (SELECT 1 FROM work_item_assignees picked WHERE picked.work_item_id=w.id AND picked.user_id=:assigneeId)"
      : "",
    filters.startDate ? "COALESCE(w.ends_on,w.starts_on)>=:startDate" : "",
    filters.endDate ? "w.starts_on<=:endDate" : "",
    filters.year ? "(YEAR(w.starts_on)=:gregorianYear OR d.receipt_year_buddhist=:year)" : "",
    filters.q
      ? `(
          w.title LIKE :search OR COALESCE(w.details,'') LIKE :search
          OR COALESCE(d.document_number,'') LIKE :search
          OR CONCAT(LPAD(COALESCE(d.receipt_number,0),3,'0'),'/',COALESCE(d.receipt_year_buddhist,'')) LIKE :search
          OR EXISTS (
            SELECT 1 FROM work_item_assignees search_assignee
            INNER JOIN users search_user ON search_user.id=search_assignee.user_id
            WHERE search_assignee.work_item_id=w.id
              AND CONCAT(COALESCE(search_user.prefix,''),search_user.firstname,' ',search_user.lastname) LIKE :search
          )
        )`
      : "",
  ].filter(Boolean).join(" AND ");

  const [rows] = await db.execute<WorkItemRow[]>(
    `SELECT COUNT(*) OVER() total_count,w.id,w.incoming_document_id,w.title,w.details,
            DATE_FORMAT(w.starts_on,'%Y-%m-%d') start_date,
            DATE_FORMAT(w.ends_on,'%Y-%m-%d') end_date,
            TIME_FORMAT(w.start_time,'%H:%i') start_time,
            TIME_FORMAT(w.end_time,'%H:%i') end_time,
            w.status,w.show_on_calendar,w.is_hidden,
            DATE_FORMAT(w.updated_at,'%Y-%m-%d %H:%i') updated_at,
            g.name_th group_name,d.receipt_number,d.receipt_year_buddhist,d.document_number,
            GROUP_CONCAT(a.user_id ORDER BY u.firstname,u.lastname SEPARATOR ',') assignee_ids,
            GROUP_CONCAT(CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname)
              ORDER BY u.firstname,u.lastname SEPARATOR '||') assignee_names
     FROM work_items w
     INNER JOIN work_groups g ON g.id=w.work_group_id
     LEFT JOIN incoming_documents d ON d.id=w.incoming_document_id
     LEFT JOIN work_item_assignees a ON a.work_item_id=w.id
     LEFT JOIN users u ON u.id=a.user_id
     WHERE ${conditions}
     GROUP BY w.id,g.name_th,d.receipt_number,d.receipt_year_buddhist,d.document_number
     ORDER BY
       CASE w.status WHEN 'in_progress' THEN 0 ELSE 1 END,
       w.starts_on IS NULL,w.starts_on,w.start_time IS NULL,w.start_time,w.id DESC
     LIMIT ${options.page ? 25 : 250} OFFSET ${options.page ? (safePage(options.page) - 1) * 25 : 0}`,
    {
      actorId,
      assigneeId: filters.assigneeId,
      endDate: filters.endDate,
      groupId: filters.groupId,
      gregorianYear: filters.year ? filters.year - 543 : null,
      incomingDocumentId: incomingDocumentId ?? null,
      search: `%${filters.q}%`,
      startDate: filters.startDate,
      status: filters.status,
      year: filters.year,
    },
  );
  return rows;
}

export async function getWorkItem(id: number, actorId: number, role: StaffSystemRole) {
  const filters: WorkDirectoryFilters = {
    assigneeId: null,
    endDate: null,
    groupId: null,
    q: "",
    startDate: null,
    status: "all",
    year: null,
  };
  const [row] = await db.execute<WorkItemRow[]>(
    `SELECT w.id,w.incoming_document_id,w.work_group_id,w.title,w.details,
            DATE_FORMAT(w.starts_on,'%Y-%m-%d') start_date,
            DATE_FORMAT(w.ends_on,'%Y-%m-%d') end_date,
            TIME_FORMAT(w.start_time,'%H:%i') start_time,
            TIME_FORMAT(w.end_time,'%H:%i') end_time,
            w.status,w.show_on_calendar,w.is_hidden,
            DATE_FORMAT(w.updated_at,'%Y-%m-%d %H:%i') updated_at,
            g.name_th group_name,d.receipt_number,d.receipt_year_buddhist,d.document_number,
            GROUP_CONCAT(a.user_id ORDER BY u.firstname,u.lastname SEPARATOR ',') assignee_ids,
            GROUP_CONCAT(CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname)
              ORDER BY u.firstname,u.lastname SEPARATOR '||') assignee_names
     FROM work_items w
     INNER JOIN work_groups g ON g.id=w.work_group_id
     LEFT JOIN incoming_documents d ON d.id=w.incoming_document_id
     LEFT JOIN work_item_assignees a ON a.work_item_id=w.id
     LEFT JOIN users u ON u.id=a.user_id
     WHERE w.id=:id
       AND ${workReadScope(role)}
     GROUP BY w.id,g.name_th,d.receipt_number,d.receipt_year_buddhist,d.document_number
     LIMIT 1`,
    { actorId, id, ...filters },
  );
  return row[0] ?? null;
}

export async function getIncomingDocuments(
  filters: IncomingDocumentFilters,
  actorId: number,
  role: StaffSystemRole,
  page?: number,
) {
  const conditions = [
    documentReadScope(role),
    filters.groupId ? "d.work_group_id=:groupId" : "",
    filters.year ? "d.receipt_year_buddhist=:year" : "",
    filters.q
      ? `(
          d.subject LIKE :search OR COALESCE(d.sender,'') LIKE :search
          OR COALESCE(d.document_number,'') LIKE :search
          OR CONCAT(LPAD(d.receipt_number,3,'0'),'/',d.receipt_year_buddhist) LIKE :search
        )`
      : "",
  ].filter(Boolean);
  const [rows] = await db.execute<IncomingDocumentRow[]>(
    `SELECT COUNT(*) OVER() total_count,d.id,d.urgency,d.receipt_year_buddhist,d.receipt_number,
            DATE_FORMAT(d.received_on,'%Y-%m-%d') received_on,d.document_number,
            DATE_FORMAT(d.document_date,'%Y-%m-%d') document_date,
            d.subject,d.sender,d.note,g.name_th group_name,COUNT(DISTINCT w.id) work_count,
            GROUP_CONCAT(DISTINCT ia.user_id ORDER BY iu.firstname,iu.lastname SEPARATOR ',') assignee_ids,
            GROUP_CONCAT(DISTINCT CONCAT(COALESCE(iu.prefix,''),iu.firstname,' ',iu.lastname)
              ORDER BY iu.firstname,iu.lastname SEPARATOR '||') assignee_names
     FROM incoming_documents d
     INNER JOIN work_groups g ON g.id=d.work_group_id
     LEFT JOIN work_items w ON w.incoming_document_id=d.id
     LEFT JOIN incoming_document_assignees ia ON ia.incoming_document_id=d.id
     LEFT JOIN users iu ON iu.id=ia.user_id
     ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
     GROUP BY d.id,g.name_th
     ORDER BY d.received_on DESC,d.receipt_number DESC,d.id DESC
     LIMIT ${page ? 25 : 250} OFFSET ${page ? (safePage(page) - 1) * 25 : 0}`,
    { actorId: actorId ?? null, groupId: filters.groupId, search: `%${filters.q}%`, year: filters.year },
  );
  return rows;
}

function csvIds(value: string | null) {
  return (value ?? "").split(",").filter(Boolean).map(Number).filter(Number.isSafeInteger);
}

function safePage(page: number) { return Number.isSafeInteger(page) && page > 0 && page <= 1_000_000 ? page : 1; }
export async function workDirectoryPage(options: Parameters<typeof getWorkItems>[0], requested: number) {
  let page = safePage(requested);
  let items = await getWorkItems({ ...options, page });
  if (!items.length && page > 1) { page = 1; items = await getWorkItems({ ...options, page }); }
  return { items, page, total: Number(items[0]?.total_count ?? 0) };
}
export async function incomingDocumentPage(filters: IncomingDocumentFilters, actorId: number, role: StaffSystemRole, requested: number) {
  let page = safePage(requested);
  let items = await getIncomingDocuments(filters, actorId, role, page);
  if (!items.length && page > 1) { page = 1; items = await getIncomingDocuments(filters, actorId, role, page); }
  return { items, page, total: Number(items[0]?.total_count ?? 0) };
}

export async function getIncomingDocument(id: number, actorId: number, role: StaffSystemRole) {
  const [rows] = await db.execute<IncomingDocumentRow[]>(
    `SELECT d.id,d.work_group_id,d.urgency,d.receipt_year_buddhist,d.receipt_number,
            DATE_FORMAT(d.received_on,'%Y-%m-%d') received_on,d.document_number,
            DATE_FORMAT(d.document_date,'%Y-%m-%d') document_date,
            d.subject,d.sender,d.note,g.name_th group_name,COUNT(DISTINCT w.id) work_count,
            GROUP_CONCAT(DISTINCT ia.user_id ORDER BY iu.firstname,iu.lastname SEPARATOR ',') assignee_ids,
            GROUP_CONCAT(DISTINCT CONCAT(COALESCE(iu.prefix,''),iu.firstname,' ',iu.lastname)
              ORDER BY iu.firstname,iu.lastname SEPARATOR '||') assignee_names
     FROM incoming_documents d
     INNER JOIN work_groups g ON g.id=d.work_group_id
     LEFT JOIN work_items w ON w.incoming_document_id=d.id
     LEFT JOIN incoming_document_assignees ia ON ia.incoming_document_id=d.id
     LEFT JOIN users iu ON iu.id=ia.user_id
     WHERE d.id=:id
       AND ${documentReadScope(role)}
     GROUP BY d.id,g.name_th
     LIMIT 1`,
    { actorId, id },
  );
  const document = rows[0] ?? null;
  if (!document) return null;
  return { ...document, assigneeIdList: csvIds(document.assignee_ids) };
}

export async function getIncomingDocumentAttachments(id: number) {
  const [rows] = await db.execute<IncomingDocumentAttachmentRow[]>(
    `SELECT id,storage_key,original_filename,mime_type,size_bytes,sha256,
            DATE_FORMAT(created_at,'%Y-%m-%d %H:%i') created_at
     FROM incoming_document_attachments
     WHERE incoming_document_id=:id
     ORDER BY created_at,id`,
    { id },
  );
  return rows;
}

export async function getWorkFormOptions(
  currentDocumentId?: number | null,
  currentAssigneeIds: readonly number[] = [],
  currentWorkGroupId?: number | null,
): Promise<WorkFormOptions> {
  const savedIds = [...new Set(currentAssigneeIds.filter((id) => Number.isSafeInteger(id) && id > 0))];
  const savedAssigneeClause = savedIds.length
    ? ` OR u.id IN (${savedIds.map(() => "?").join(",")})`
    : "";
  const [[workGroups], [assignees], [incomingDocuments]] = await Promise.all([
    db.execute<WorkGroupOption[]>(
      `SELECT id,name_th name,is_active FROM work_groups
       WHERE is_active=1 OR id=:currentWorkGroupId ORDER BY sort_order,name_th`,
      { currentWorkGroupId: currentWorkGroupId ?? 0 },
    ),
    db.execute<StaffOption[]>(
      `SELECT u.id,CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) label,
              CASE WHEN u.deleted_at IS NULL AND u.role IN ('admin','executive','teacher','trainee')
                    AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
                    AND (u.role<>'trainee' OR (t.training_starts_on<=CURRENT_DATE() AND t.training_ends_on>=CURRENT_DATE()))
                   THEN 1 ELSE 0 END is_active
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
       WHERE (
         u.deleted_at IS NULL AND u.role IN ('admin','executive','teacher','trainee')
         AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
         AND (u.role<>'trainee' OR (t.training_starts_on<=CURRENT_DATE() AND t.training_ends_on>=CURRENT_DATE()))
       )${savedAssigneeClause}
       ORDER BY FIELD(u.role,'executive','admin','teacher','trainee'),u.firstname,u.lastname`,
      savedIds,
    ),
    db.execute<IncomingDocumentOption[]>(
      `SELECT id,CONCAT(LPAD(receipt_number,3,'0'),'/',receipt_year_buddhist,' · ',subject) label
       FROM incoming_documents ORDER BY received_on DESC,receipt_number DESC LIMIT 300`,
    ),
  ]);
  // Never drop a saved relationship merely because its document is older than the picker window.
  if (currentDocumentId && !incomingDocuments.some((document) => Number(document.id) === Number(currentDocumentId))) {
    const [current] = await db.execute<IncomingDocumentOption[]>(
      `SELECT id,CONCAT(LPAD(receipt_number,3,'0'),'/',receipt_year_buddhist,' · ',subject) label FROM incoming_documents WHERE id=:id`,
      { id: currentDocumentId },
    );
    incomingDocuments.unshift(...current);
  }
  return { assignees, incomingDocuments, workGroups };
}

export async function getWorkGroups() {
  const [workGroups] = await db.execute<WorkGroupOption[]>(
    `SELECT id,name_th name,is_active FROM work_groups ORDER BY is_active DESC,sort_order,name_th`,
  );
  return workGroups;
}
