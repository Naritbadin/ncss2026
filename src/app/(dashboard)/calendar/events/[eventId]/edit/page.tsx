import type { RowDataPacket } from "mysql2";
import { notFound } from "next/navigation";

import { updateCalendarEvent } from "@/actions/calendar";
import { CalendarEventFormFields } from "@/components/calendar-event-form-fields";
import { InlineActionForm } from "@/components/inline-action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { canManageCalendarEvent } from "@/lib/calendar-access";
import { db } from "@/lib/db";

type Props = { params: Promise<{ eventId: string }> };

export default async function EditEvent({ params }: Props) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const { eventId } = await params;
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT id,DATE_FORMAT(event_date,'%Y-%m-%d') event_date,
     DATE_FORMAT(end_date,'%Y-%m-%d') end_date,start_time,end_time,title,
     description,location,event_type,created_by_user_id FROM school_calendar_events WHERE id=:id LIMIT 1`,
    { id: Number(eventId) },
  );
  const event = rows[0];
  if (!event || !canManageCalendarEvent(user.role, user.id, Number(event.created_by_user_id))) notFound();
  const editableEvent = {
    description: event.description ?? null,
    endDate: event.end_date ?? null,
    endTime: event.end_time ?? null,
    eventDate: event.event_date,
    eventType: event.event_type,
    id: Number(event.id),
    location: event.location ?? null,
    startTime: event.start_time ?? null,
    title: event.title,
  };

  return (
    <div className="max-w-2xl space-y-6">
      <section><p className="text-sm font-medium text-brand">ปฏิทินโรงเรียน</p><h2 className="mt-1 text-2xl font-semibold">แก้ไขกิจกรรม</h2></section>
      <Card>
        <CardHeader><CardTitle>{event.title}</CardTitle></CardHeader>
        <CardContent>
          <InlineActionForm
            action={updateCalendarEvent}
            className="grid gap-4 sm:grid-cols-2"
            errorMessage="ไม่สามารถบันทึกการแก้ไขได้ กรุณาตรวจสอบช่วงวันที่และรายละเอียด"
            feedbackClassName="sm:col-span-2"
          >
            <CalendarEventFormFields defaultDate={event.event_date} event={editableEvent} />
            <SubmitButton pendingText="กำลังบันทึก">บันทึกการแก้ไข</SubmitButton>
          </InlineActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
