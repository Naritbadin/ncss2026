"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { RowDataPacket } from "mysql2";

import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_KINDS,
  normalizeAnnouncementDateTime,
  type AnnouncementAudience,
  type AnnouncementKind,
} from "@/lib/announcements";
import { requireRole } from "@/lib/auth";
import { withTransaction } from "@/lib/db-transaction";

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
  const pushEnabled = formData.get("pushEnabled") === "on";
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

  return { audience, body, endsAt, kind, pushEnabled, startsAt, status, title };
}

function revalidateAnnouncementPages() {
  revalidatePath("/notifications");
  revalidatePath("/student/notifications");
  revalidatePath("/calendar");
  revalidatePath("/student/calendar");
}

export async function createAnnouncement(formData: FormData) {
  const actor = await requireRole(["admin", "executive"]);
  const data = announcementData(formData);
  await withTransaction(async (connection) => {
    const [result] = await connection.execute(
      `INSERT INTO announcements
        (title,body,kind,audience,status,push_enabled,starts_at,ends_at,created_by_user_id,updated_by_user_id)
       VALUES(:title,:body,:kind,:audience,:status,:pushEnabled,:startsAt,:endsAt,:actorId,:actorId)`,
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
  redirect("/notifications#announcements");
}

export async function updateAnnouncement(formData: FormData) {
  const actor = await requireRole(["admin", "executive"]);
  const id = announcementId(formData);
  const data = announcementData(formData);
  await withTransaction(async (connection) => {
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT title,audience,status,push_enabled FROM announcements WHERE id=:id FOR UPDATE`,
      { id },
    );
    if (!rows[0]) throw new Error("ANNOUNCEMENT_NOT_FOUND");
    await connection.execute(
      `UPDATE announcements
       SET title=:title,body=:body,kind=:kind,audience=:audience,status=:status,push_enabled=:pushEnabled,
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
  redirect("/notifications#announcements");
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

export async function deleteAnnouncement(formData: FormData) {
  const actor = await requireRole(["admin", "executive"]);
  const id = announcementId(formData);

  await withTransaction(async (connection) => {
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT id,title,audience,status,starts_at,ends_at,created_by_user_id,updated_by_user_id,
              created_at,updated_at
       FROM announcements
       WHERE id=:id
       LIMIT 1
       FOR UPDATE`,
      { id },
    );
    const announcement = rows[0];
    if (!announcement) throw new Error("ANNOUNCEMENT_NOT_FOUND");

    const [dismissalRows] = await connection.execute<RowDataPacket[]>(
      `SELECT COUNT(*) dismissal_count
       FROM announcement_daily_dismissals
       WHERE announcement_id=:id`,
      { id },
    );
    const dismissalCount = Number(dismissalRows[0]?.dismissal_count ?? 0);

    await connection.execute(
      `DELETE FROM announcement_daily_dismissals WHERE announcement_id=:id`,
      { id },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values)
       VALUES(:actorId,'delete_announcement','announcements',:id,
              JSON_OBJECT('title',:title,'audience',:audience,'status',:status,
                          'starts_at',:startsAt,'ends_at',:endsAt,
                          'dismissal_count',:dismissalCount))`,
      {
        actorId: actor.id,
        audience: announcement.audience,
        dismissalCount,
        endsAt: announcement.ends_at,
        id,
        startsAt: announcement.starts_at,
        status: announcement.status,
        title: announcement.title,
      },
    );
    await connection.execute(`DELETE FROM announcements WHERE id=:id`, { id });
  });

  revalidateAnnouncementPages();
  redirect("/notifications#announcements");
}
