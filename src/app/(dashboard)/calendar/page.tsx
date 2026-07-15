import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { CalendarDays, MapPin, Pencil, Trash2 } from "lucide-react";

import { createCalendarEvent, deleteCalendarEvent, deleteSchoolCalendarDay } from "@/actions/calendar";
import { InlineActionForm } from "@/components/inline-action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SchoolCalendarGrid, type CalendarGridDay, type CalendarGridEvent } from "@/components/school-calendar-grid";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, isWeekend, monthRange } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type EventRow = RowDataPacket & {
  id: number;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  title: string;
  description: string | null;
  location: string | null;
  event_type: string;
  created_by_user_id: number;
  creator_name: string;
};

type DayRow = RowDataPacket & {
  calendar_date: string;
  day_type: "school_day" | "holiday";
  title: string | null;
};

type Props = { searchParams?: Promise<{ month?: string }> };

function monthCells(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1));
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const cells: Array<string | null> = Array(first.getUTCDay()).fill(null);
  for (let day = 1; day <= count; day += 1) {
    cells.push(`${year}-${String(monthNumber).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  }
  while (cells.length % 7) cells.push(null);
  return cells;
}

export default async function CalendarPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const params = await searchParams;
  const current = bangkokNow().date.slice(0, 7);
  const selectedRange = monthRange(params?.month);
  const selectedMonth = selectedRange ? String(params?.month) : current;
  const range = selectedRange ?? monthRange(current);
  if (!range) throw new Error("INVALID_CURRENT_MONTH");
  const month = selectedMonth;

  const [events] = await db.execute<EventRow[]>(
    `SELECT e.id,DATE_FORMAT(e.event_date,'%Y-%m-%d') event_date,e.start_time,e.end_time,
     e.title,e.description,e.location,e.event_type,e.created_by_user_id,
     CONCAT(u.prefix,u.firstname,' ',u.lastname) creator_name
     FROM school_calendar_events e INNER JOIN users u ON u.id=e.created_by_user_id
     WHERE e.event_date>=:start AND e.event_date<:end ORDER BY e.event_date,e.start_time,e.id`,
    range,
  );
  const [days] = await db.execute<DayRow[]>(
    `SELECT DATE_FORMAT(calendar_date,'%Y-%m-%d') calendar_date,day_type,title
     FROM school_calendar WHERE calendar_date>=:start AND calendar_date<:end`,
    range,
  );

  const cells = monthCells(month);
  const dayMap = new Map(days.map((day) => [day.calendar_date, day]));
  const calendarDays: CalendarGridDay[] = cells.filter((date): date is string => Boolean(date)).map((date) => {
    const override = dayMap.get(date);
    return {
      date,
      holiday: override?.day_type === "holiday" || (!override && isWeekend(date)),
      schoolDay: override?.day_type === "school_day",
      title: override?.title ?? null,
    };
  });
  const calendarEvents: CalendarGridEvent[] = events.map((event) => ({
    id: Number(event.id),
    eventDate: event.event_date,
    startTime: event.start_time,
    endTime: event.end_time,
    title: event.title,
    description: event.description,
    location: event.location,
    eventType: event.event_type,
    creatorName: event.creator_name,
    canEdit: user.role === "admin" || user.id === Number(event.created_by_user_id),
  }));
  const monthLabel = new Intl.DateTimeFormat("th-TH", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(new Date(`${month}-01T00:00:00+07:00`));

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand">ปฏิทินโรงเรียน</p>
          <h2 className="mt-1 text-2xl font-semibold">{monthLabel}</h2>
          <p className="mt-1 text-muted-foreground">กิจกรรม งาน วันเรียน และวันหยุดของโรงเรียน</p>
        </div>
        <form className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <Input aria-label="เลือกเดือน" defaultValue={month} name="month" type="month" />
          <SubmitButton className="w-full sm:w-auto" pendingText="กำลังเปิด" variant="outline">เปิดเดือน</SubmitButton>
        </form>
      </section>

      <Card>
        <CardContent className="p-3 sm:p-4">
          <SchoolCalendarGrid cells={cells} days={calendarDays} events={calendarEvents} />
        </CardContent>
      </Card>

      {user.role !== "executive" ? (
        <Card>
          <CardHeader><CardTitle>เพิ่มกิจกรรม</CardTitle></CardHeader>
          <CardContent>
            <InlineActionForm
              action={createCalendarEvent}
              className="grid gap-4 sm:grid-cols-2"
              errorMessage="ไม่สามารถบันทึกกิจกรรมได้ กรุณาตรวจสอบวันที่ เวลา และรายละเอียด"
              feedbackClassName="sm:col-span-2"
            >
              <label className="space-y-1.5 text-sm font-medium">
                <span>วันที่จัดกิจกรรม</span>
                <Input name="eventDate" required type="date" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5 text-sm font-medium"><span>เวลาเริ่ม</span><Input name="startTime" type="time" /></label>
                <label className="space-y-1.5 text-sm font-medium"><span>เวลาสิ้นสุด</span><Input name="endTime" type="time" /></label>
              </div>
              <label className="space-y-1.5 text-sm font-medium sm:col-span-2"><span>ชื่อกิจกรรมหรืองาน</span><Input maxLength={180} name="title" required /></label>
              <label className="space-y-1.5 text-sm font-medium"><span>สถานที่</span><Input maxLength={180} name="location" /></label>
              <label className="space-y-1.5 text-sm font-medium"><span>ประเภท</span><Select name="eventType"><option value="activity">กิจกรรม</option><option value="work">งาน</option><option value="meeting">ประชุม</option><option value="other">อื่น ๆ</option></Select></label>
              <label className="space-y-1.5 text-sm font-medium sm:col-span-2"><span>รายละเอียดโดยย่อ</span><textarea className="min-h-24 w-full rounded-md border bg-white p-3 text-sm outline-none focus:ring-2 focus:ring-ring/35" maxLength={2000} name="description" /></label>
              <SubmitButton className="w-full sm:w-fit" pendingText="กำลังบันทึก">บันทึกกิจกรรม</SubmitButton>
            </InlineActionForm>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5" />รายการเดือนนี้</CardTitle></CardHeader>
        <CardContent>
          <div className="space-y-3">
            {events.length ? events.map((event) => (
              <div className="flex flex-col gap-3 rounded-md border p-4 sm:flex-row sm:items-start sm:justify-between" key={event.id}>
                <div>
                  <p className="font-medium">{event.title}</p>
                  <p className="text-sm text-muted-foreground">{event.event_date} {event.start_time?.slice(0, 5) ?? ""} · โดย {event.creator_name}</p>
                  {event.location ? <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-4 w-4" />{event.location}</p> : null}
                  {event.description ? <p className="mt-2 text-sm">{event.description}</p> : null}
                </div>
                {user.role === "admin" || user.id === Number(event.created_by_user_id) ? (
                  <div className="flex gap-2">
                    <Button asChild size="icon" variant="outline"><Link aria-label="แก้ไขกิจกรรม" href={`/calendar/events/${event.id}/edit`}><Pencil className="h-4 w-4" /></Link></Button>
                    <InlineActionForm action={deleteCalendarEvent} errorMessage="ไม่สามารถลบกิจกรรมได้" successMessage=""><input name="eventId" type="hidden" value={event.id} /><SubmitButton aria-label="ลบกิจกรรม" pendingText="..." size="icon" variant="destructive"><Trash2 className="h-4 w-4" /></SubmitButton></InlineActionForm>
                  </div>
                ) : null}
              </div>
            )) : <p className="text-sm text-muted-foreground">ยังไม่มีกิจกรรมในเดือนนี้</p>}
          </div>
        </CardContent>
      </Card>

      {user.role === "admin" && days.length ? (
        <Card>
          <CardHeader><CardTitle>จัดการวันหยุดและวันเรียนชดเชย</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {days.map((day) => (
                <div className="flex flex-col gap-3 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between" key={day.calendar_date}>
                  <div><p className="font-medium">{day.calendar_date} · {day.day_type === "holiday" ? "วันหยุด" : "วันเรียน"}</p><p className="text-sm text-muted-foreground">{day.title ?? "-"}</p></div>
                  <InlineActionForm action={deleteSchoolCalendarDay} className="self-start sm:self-auto" errorMessage="ไม่สามารถลบวันจากปฏิทินได้" successMessage=""><input name="date" type="hidden" value={day.calendar_date} /><SubmitButton aria-label="ลบวันจากปฏิทิน" pendingText="..." size="icon" variant="destructive"><Trash2 className="h-4 w-4" /></SubmitButton></InlineActionForm>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
