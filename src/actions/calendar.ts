"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";
import { requireRole } from "@/lib/auth";
import { canManageCalendarEvent } from "@/lib/calendar-access";
import { withTransaction } from "@/lib/db-transaction";
import { normalizeDateInput } from "@/lib/school-time";

const eventTypes = ["activity", "work", "meeting", "other"];

function eventData(formData: FormData) {
  const rawEndDate = String(formData.get("endDate") ?? "").trim();
  const data = {
    eventDate: normalizeDateInput(String(formData.get("eventDate") ?? "")) ?? "",
    endDate: rawEndDate ? normalizeDateInput(rawEndDate) : null,
    startTime: String(formData.get("startTime") ?? "") || null,
    endTime: String(formData.get("endTime") ?? "") || null,
    title: String(formData.get("title") ?? "").trim(),
    description: String(formData.get("description") ?? "").trim() || null,
    location: String(formData.get("location") ?? "").trim() || null,
    eventType: String(formData.get("eventType") ?? "activity"),
  };
  const validTime = (value: string | null) =>
    value === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  const validDateRange = !rawEndDate || (data.endDate !== null && data.endDate > data.eventDate);
  const validTimeRange = Boolean(data.endDate) || !data.startTime || !data.endTime || data.endTime >= data.startTime;
  if (
    !data.eventDate ||
    !validDateRange ||
    !validTime(data.startTime) ||
    !validTime(data.endTime) ||
    !validTimeRange ||
    !data.title ||
    data.title.length > 180 ||
    (data.description?.length ?? 0) > 2000 ||
    (data.location?.length ?? 0) > 180 ||
    !eventTypes.includes(data.eventType)
  ) {
    throw new Error("INVALID_EVENT");
  }
  return data;
}

function eventId(formData: FormData) {
  const id = Number(formData.get("eventId"));
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("INVALID_EVENT_ID");
  return id;
}

export async function createCalendarEvent(formData: FormData) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const data = eventData(formData);
  await withTransaction(async (connection) => {
    const [result] = await connection.execute(
      `INSERT INTO school_calendar_events(event_date,end_date,start_time,end_time,title,description,location,event_type,created_by_user_id)
       VALUES(:eventDate,:endDate,:startTime,:endTime,:title,:description,:location,:eventType,:userId)`,
      { ...data, userId: user.id },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
       VALUES(:userId,'create_calendar_event','school_calendar_events',:id,
              JSON_OBJECT('title',:title,'date',:eventDate,'end_date',:endDate))`,
      {
        endDate: data.endDate,
        eventDate: data.eventDate,
        id: "insertId" in result ? result.insertId : null,
        title: data.title,
        userId: user.id,
      },
    );
  });
  revalidatePath("/calendar");
  redirect(`/calendar?month=${data.eventDate.slice(0,7)}`);
}

export async function updateCalendarEvent(formData: FormData) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const id = eventId(formData);
  const data = eventData(formData);
  await withTransaction(async (connection) => {
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT created_by_user_id,title,DATE_FORMAT(event_date,'%Y-%m-%d') event_date,
              DATE_FORMAT(end_date,'%Y-%m-%d') end_date
       FROM school_calendar_events WHERE id=:id LIMIT 1 FOR UPDATE`,
      { id },
    );
    const existing = rows[0];
    if (!existing || !canManageCalendarEvent(user.role, user.id, Number(existing.created_by_user_id))) {
      throw new Error("EVENT_ACCESS_DENIED");
    }
    await connection.execute(
      `UPDATE school_calendar_events
       SET event_date=:eventDate,end_date=:endDate,start_time=:startTime,end_time=:endTime,
           title=:title,description=:description,location=:location,event_type=:eventType
       WHERE id=:id`,
      { ...data, id },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values)
       VALUES(:userId,'update_calendar_event','school_calendar_events',:id,
              JSON_OBJECT('title',:oldTitle,'date',:oldDate,'end_date',:oldEndDate),
              JSON_OBJECT('title',:title,'date',:eventDate,'end_date',:endDate))`,
      {
        endDate: data.endDate,
        eventDate: data.eventDate,
        id,
        oldDate: existing.event_date,
        oldEndDate: existing.end_date,
        oldTitle: existing.title,
        title: data.title,
        userId: user.id,
      },
    );
  });
  revalidatePath("/calendar");
  redirect(`/calendar?month=${data.eventDate.slice(0,7)}`);
}

export async function deleteCalendarEvent(formData: FormData) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const id = eventId(formData);
  await withTransaction(async (connection) => {
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT created_by_user_id,title,DATE_FORMAT(event_date,'%Y-%m-%d') event_date,
              DATE_FORMAT(end_date,'%Y-%m-%d') end_date
       FROM school_calendar_events WHERE id=:id LIMIT 1 FOR UPDATE`,
      { id },
    );
    const existing = rows[0];
    if (!existing || !canManageCalendarEvent(user.role, user.id, Number(existing.created_by_user_id))) {
      throw new Error("EVENT_ACCESS_DENIED");
    }
    await connection.execute(`DELETE FROM school_calendar_events WHERE id=:id`, { id });
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values)
       VALUES(:userId,'delete_calendar_event','school_calendar_events',:id,
              JSON_OBJECT('title',:title,'date',:date,'end_date',:endDate))`,
      {
        date: existing.event_date,
        endDate: existing.end_date,
        id,
        title: existing.title,
        userId: user.id,
      },
    );
  });
  revalidatePath("/calendar");
}

export async function deleteSchoolCalendarDay(formData: FormData) {
  const actor = await requireRole(["admin", "executive"]);
  const date = normalizeDateInput(String(formData.get("date") ?? ""));
  if (!date) throw new Error("INVALID_DATE");
  await withTransaction(async (connection) => {
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT day_type,title FROM school_calendar WHERE calendar_date=:date FOR UPDATE`,
      { date },
    );
    if (!rows[0]) throw new Error("CALENDAR_DAY_NOT_FOUND");
    await connection.execute(`DELETE FROM school_calendar WHERE calendar_date=:date`, { date });
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,old_values)
       VALUES(:actorId,'delete_school_calendar_day','school_calendar',
              JSON_OBJECT('date',:date,'day_type',:dayType,'title',:title))`,
      {
        actorId: actor.id,
        date,
        dayType: rows[0].day_type,
        title: rows[0].title,
      },
    );
  });
  revalidatePath("/calendar");
  revalidatePath("/admin/settings");
}
