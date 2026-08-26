"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { RowDataPacket } from "mysql2";

import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_KINDS,
  announcementTargetAudienceFor,
  normalizeAnnouncementDateTime,
  type AnnouncementAudience,
  type AnnouncementKind,
} from "@/lib/announcements";
import { requireRole, requireUser } from "@/lib/auth";
import { withTransaction } from "@/lib/db-transaction";
import { bangkokNow } from "@/lib/school-time";

const announcementStatuses = ["draft", "published"] as const;

function announcementId(formData: FormData) {
  const id = Number(formData.get("announcementId"));
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("INVALID_ANNOUNCEMENT_ID");
  return id;
}

function announcementData(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const kind = String(formData.get("kind") ?? "news") as AnnouncementKind;
  const audience = String(formData.get("audience") ?? "all") as AnnouncementAudience;
  const status = String(formData.get("status") ?? "draft") as typeof announcementStatuses[number];
  const startsAt = normalizeAnnouncementDateTime(String(formData.get("startsAt") ?? ""));
  const rawEndsAt = String(formData.get("endsAt") ?? "");
  const endsAt = rawEndsAt ? normalizeAnnouncementDateTime(rawEndsAt) : null;

  if (
    !title || title.length > 180 ||
    !body || body.length > 5000 ||
    !ANNOUNCEMENT_KINDS.includes(kind) ||
    !ANNOUNCEMENT_AUDIENCES.includes(audience) ||
    !announcementStatuses.includes(status) ||
    !startsAt ||
    (rawEndsAt && !endsAt) ||
    (endsAt && endsAt < startsAt)
  ) {
    throw new Error("INVALID_ANNOUNCEMENT");
  }

  return { audience, body, endsAt, kind, startsAt, status, title };
}

function revalidateAnnouncementPages() {
  revalidatePath("/calendar");
  revalidatePath("/student/calendar");
}

export async function createAnnouncement(formData: FormData) {
  const actor = await requireRole(["admin", "executive"]);
  const data = announcementData(formData);
  await withTransaction(async (connection) => {
    const [result] = await connection.execute(
      `INSERT INTO announcements
        (title,body,kind,audience,status,starts_at,ends_at,created_by_user_id,updated_by_user_id)
       VALUES(:title,:body,:kind,:audience,:status,:startsAt,:endsAt,:actorId,:actorId)`,
      { ...data, actorId: actor.id },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
       VALUES(:actorId,'create_announcement','announcements',:id,
              JSON_OBJECT('title',:title,'audience',:audience,'status',:status))`,
      {
        actorId: actor.id,
        audience: data.audience,
        id: "insertId" in result ? result.insertId : null,
        status: data.status,
        title: data.title,
      },
    );
  });
  revalidateAnnouncementPages();
  redirect("/calendar#announcements");
}

export async function updateAnnouncement(formData: FormData) {
  const actor = await requireRole(["admin", "executive"]);
  const id = announcementId(formData);
  const data = announcementData(formData);
  await withTransaction(async (connection) => {
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT title,audience,status FROM announcements WHERE id=:id FOR UPDATE`,
      { id },
    );
    if (!rows[0]) throw new Error("ANNOUNCEMENT_NOT_FOUND");
    await connection.execute(
      `UPDATE announcements
       SET title=:title,body=:body,kind=:kind,audience=:audience,status=:status,
           starts_at=:startsAt,ends_at=:endsAt,updated_by_user_id=:actorId
       WHERE id=:id`,
      { ...data, actorId: actor.id, id },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values)
       VALUES(:actorId,'update_announcement','announcements',:id,
              JSON_OBJECT('title',:oldTitle,'audience',:oldAudience,'status',:oldStatus),
              JSON_OBJECT('title',:title,'audience',:audience,'status',:status))`,
      {
        actorId: actor.id,
        audience: data.audience,
        id,
        oldAudience: rows[0].audience,
        oldStatus: rows[0].status,
        oldTitle: rows[0].title,
        status: data.status,
        title: data.title,
      },
    );
  });
  revalidateAnnouncementPages();
  redirect("/calendar#announcements");
}

export async function archiveAnnouncement(formData: FormData) {
  const actor = await requireRole(["admin", "executive"]);
  const id = announcementId(formData);
  await withTransaction(async (connection) => {
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT title,status FROM announcements WHERE id=:id FOR UPDATE`,
      { id },
    );
    if (!rows[0]) throw new Error("ANNOUNCEMENT_NOT_FOUND");
    await connection.execute(
      `UPDATE announcements SET status='archived',updated_by_user_id=:actorId WHERE id=:id`,
      { actorId: actor.id, id },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values)
       VALUES(:actorId,'archive_announcement','announcements',:id,
              JSON_OBJECT('title',:title,'status',:oldStatus),JSON_OBJECT('status','archived'))`,
      { actorId: actor.id, id, oldStatus: rows[0].status, title: rows[0].title },
    );
  });
  revalidateAnnouncementPages();
}

export async function dismissDailyPopupForToday(announcementIdsInput: number[], calendarEventIdsInput: number[]) {
  const user = await requireUser();
  const announcementIds = [...new Set(announcementIdsInput)].filter((id) => Number.isSafeInteger(id) && id > 0);
  const calendarEventIds = [...new Set(calendarEventIdsInput)].filter((id) => Number.isSafeInteger(id) && id > 0);
  if (
    (!announcementIds.length && !calendarEventIds.length) ||
    announcementIds.length > 20 ||
    calendarEventIds.length > 20
  ) return;

  const targetAudience = announcementTargetAudienceFor(user.accountType);
  await withTransaction(async (connection) => {
    const today = bangkokNow().date;

    if (announcementIds.length) {
      const placeholders = announcementIds.map(() => "?").join(",");
      const [rows] = await connection.query<RowDataPacket[]>(
        `SELECT id FROM announcements
         WHERE id IN (${placeholders})
           AND status='published'
           AND starts_at<=NOW()
           AND (ends_at IS NULL OR ends_at>=NOW())
           AND audience IN ('all',?)`,
        [...announcementIds, targetAudience],
      );
      const values = rows.map((row) => user.accountType === "student"
        ? [Number(row.id), null, user.id, today]
        : [Number(row.id), user.id, null, today]);
      if (values.length) {
        await connection.query(
          `INSERT IGNORE INTO announcement_daily_dismissals
            (announcement_id,staff_user_id,student_account_id,dismissed_on) VALUES ?`,
          [values],
        );
      }
    }

    if (calendarEventIds.length) {
      const placeholders = calendarEventIds.map(() => "?").join(",");
      const [rows] = await connection.query<RowDataPacket[]>(
        `SELECT id FROM school_calendar_events
         WHERE id IN (${placeholders})
           AND event_date<=?
           AND COALESCE(end_date,event_date)>=?`,
        [...calendarEventIds, today, today],
      );
      const values = rows.map((row) => user.accountType === "student"
        ? [Number(row.id), null, user.id, today]
        : [Number(row.id), user.id, null, today]);
      if (values.length) {
        await connection.query(
          `INSERT IGNORE INTO calendar_event_daily_dismissals
            (calendar_event_id,staff_user_id,student_account_id,dismissed_on) VALUES ?`,
          [values],
        );
      }
    }
  });
}
