import type { RowDataPacket } from "mysql2";
import { notFound } from "next/navigation";

import { updateCalendarEvent } from "@/actions/calendar";
import { InlineActionForm } from "@/components/inline-action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { canManageCalendarEvent } from "@/lib/calendar-access";
import { db } from "@/lib/db";

type Props = { params: Promise<{ eventId: string }> };

export default async function EditEvent({ params }: Props) {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const { eventId } = await params;
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT id,DATE_FORMAT(event_date,'%Y-%m-%d') event_date,start_time,end_time,title,
     description,location,event_type,created_by_user_id FROM school_calendar_events WHERE id=:id LIMIT 1`,
    { id: Number(eventId) },
  );
  const event = rows[0];
  if (!event || !canManageCalendarEvent(user.role, user.id, Number(event.created_by_user_id))) notFound();

  return (
    <div className="max-w-2xl space-y-6">
      <section><p className="text-sm font-medium text-brand">ปฏิทินโรงเรียน</p><h2 className="mt-1 text-2xl font-semibold">แก้ไขกิจกรรม</h2></section>
      <Card>
        <CardHeader><CardTitle>{event.title}</CardTitle></CardHeader>
        <CardContent>
          <InlineActionForm
            action={updateCalendarEvent}
            className="grid gap-4 sm:grid-cols-2"
            errorMessage="ไม่สามารถบันทึกการแก้ไขได้ กรุณาตรวจสอบวันที่ เวลา และรายละเอียด"
            feedbackClassName="sm:col-span-2"
          >
            <input name="eventId" type="hidden" value={event.id} />
            <label className="space-y-1.5 text-sm font-medium sm:col-span-2"><span>วันที่จัดกิจกรรม</span><Input defaultValue={event.event_date} name="eventDate" required type="date" /></label>
            <label className="space-y-1.5 text-sm font-medium"><span>เวลาเริ่ม</span><Input defaultValue={event.start_time?.slice(0, 5) ?? ""} name="startTime" type="time" /></label>
            <label className="space-y-1.5 text-sm font-medium"><span>เวลาสิ้นสุด</span><Input defaultValue={event.end_time?.slice(0, 5) ?? ""} name="endTime" type="time" /></label>
            <label className="space-y-1.5 text-sm font-medium sm:col-span-2"><span>ชื่อกิจกรรมหรืองาน</span><Input defaultValue={event.title} maxLength={180} name="title" required /></label>
            <label className="space-y-1.5 text-sm font-medium"><span>สถานที่</span><Input defaultValue={event.location ?? ""} maxLength={180} name="location" /></label>
            <label className="space-y-1.5 text-sm font-medium"><span>ประเภท</span><Select defaultValue={event.event_type} name="eventType"><option value="activity">กิจกรรม</option><option value="work">งาน</option><option value="meeting">ประชุม</option><option value="other">อื่น ๆ</option></Select></label>
            <label className="space-y-1.5 text-sm font-medium sm:col-span-2"><span>รายละเอียดโดยย่อ</span><textarea className="min-h-28 w-full rounded-md border bg-white p-3 text-sm outline-none focus:ring-2 focus:ring-ring/35" defaultValue={event.description ?? ""} maxLength={2000} name="description" /></label>
            <SubmitButton pendingText="กำลังบันทึก">บันทึกการแก้ไข</SubmitButton>
          </InlineActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
