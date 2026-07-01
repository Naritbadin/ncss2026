"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { normalizeDateInput } from "@/lib/school-time";

const eventTypes = ["activity", "work", "meeting", "other"];

function eventData(formData: FormData) {
  const data = {
    eventDate: normalizeDateInput(String(formData.get("eventDate") ?? "")) ?? "",
    startTime: String(formData.get("startTime") ?? "") || null,
    endTime: String(formData.get("endTime") ?? "") || null,
    title: String(formData.get("title") ?? "").trim(),
    description: String(formData.get("description") ?? "").trim() || null,
    location: String(formData.get("location") ?? "").trim() || null,
    eventType: String(formData.get("eventType") ?? "activity"),
  };
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(data.eventDate);
  const validTimeRange = !data.startTime || !data.endTime || data.endTime >= data.startTime;
  if (
    !validDate ||
    !validTimeRange ||
    !data.title ||
    data.title.length > 180 ||
    !eventTypes.includes(data.eventType)
  ) {
    throw new Error("INVALID_EVENT");
  }
  return data;
}

export async function createCalendarEvent(formData: FormData) {
  const user = await requireRole(["admin", "teacher"]);
  const data = eventData(formData);
  const [result] = await db.execute(
    `INSERT INTO school_calendar_events(event_date,end_date,start_time,end_time,title,description,location,event_type,created_by_user_id)
     VALUES(:eventDate,NULL,:startTime,:endTime,:title,:description,:location,:eventType,:userId)`,
    { ...data, userId: user.id },
  );
  await db.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values) VALUES(:userId,'create_calendar_event','school_calendar_events',:id,JSON_OBJECT('title',:title,'date',:eventDate))`,{userId:user.id,id:"insertId" in result?result.insertId:null,title:data.title,eventDate:data.eventDate});
  revalidatePath("/calendar");
  redirect(`/calendar?month=${data.eventDate.slice(0,7)}`);
}

export async function updateCalendarEvent(formData: FormData) {
  const user = await requireRole(["admin", "teacher"]); const id=Number(formData.get("eventId")); const data=eventData(formData);
  const [rows]=await db.execute<RowDataPacket[]>(`SELECT created_by_user_id,title FROM school_calendar_events WHERE id=:id LIMIT 1`,{id});
  if(!rows[0]||(user.role!=="admin"&&Number(rows[0].created_by_user_id)!==user.id))throw new Error("EVENT_ACCESS_DENIED");
  await db.execute(`UPDATE school_calendar_events SET event_date=:eventDate,end_date=NULL,start_time=:startTime,end_time=:endTime,title=:title,description=:description,location=:location,event_type=:eventType WHERE id=:id`,{...data,id});
  await db.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values) VALUES(:userId,'update_calendar_event','school_calendar_events',:id,JSON_OBJECT('title',:oldTitle),JSON_OBJECT('title',:title,'date',:eventDate))`,{userId:user.id,id,oldTitle:rows[0].title,title:data.title,eventDate:data.eventDate});
  revalidatePath("/calendar"); redirect(`/calendar?month=${data.eventDate.slice(0,7)}`);
}

export async function deleteCalendarEvent(formData: FormData) {
  const user=await requireRole(["admin","teacher"]); const id=Number(formData.get("eventId"));
  const [rows]=await db.execute<RowDataPacket[]>(`SELECT created_by_user_id,title,DATE_FORMAT(event_date,'%Y-%m-%d') event_date FROM school_calendar_events WHERE id=:id LIMIT 1`,{id});
  if(!rows[0]||(user.role!=="admin"&&Number(rows[0].created_by_user_id)!==user.id))throw new Error("EVENT_ACCESS_DENIED");
  await db.execute(`DELETE FROM school_calendar_events WHERE id=:id`,{id});
  await db.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values) VALUES(:userId,'delete_calendar_event','school_calendar_events',:id,JSON_OBJECT('title',:title,'date',:date))`,{userId:user.id,id,title:rows[0].title,date:rows[0].event_date});
  revalidatePath("/calendar");
}

export async function deleteSchoolCalendarDay(formData: FormData) {
  const admin=await requireRole(["admin"]); const date=normalizeDateInput(String(formData.get("date")??""));
  if(!date)throw new Error("INVALID_DATE");
  await db.execute(`DELETE FROM school_calendar WHERE calendar_date=:date`,{date});
  await db.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,old_values) VALUES(:adminId,'delete_school_calendar_day','school_calendar',JSON_OBJECT('date',:date))`,{adminId:admin.id,date});
  revalidatePath("/calendar"); revalidatePath("/admin/settings");
}
