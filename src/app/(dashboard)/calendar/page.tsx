import type { RowDataPacket } from "mysql2";
import { CalendarDays, MapPin, Trash2 } from "lucide-react";

import { deleteCalendarEvent, deleteSchoolCalendarDay } from "@/actions/calendar";
import { saveSchoolCalendarDay } from "@/actions/settings";
import { CalendarEventDrawer } from "@/components/calendar-event-drawer";
import { InlineActionForm } from "@/components/inline-action-form";
import { Card, CardContent } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SchoolCalendarGrid, type CalendarGridDay, type CalendarGridEvent } from "@/components/school-calendar-grid";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { canManageCalendarEvent, canManageSchoolCalendar } from "@/lib/calendar-access";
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
  const canManageDays = canManageSchoolCalendar(user.role);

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
    canEdit: canManageCalendarEvent(user.role, user.id, Number(event.created_by_user_id)),
  }));
  const monthLabel = new Intl.DateTimeFormat("th-TH", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(new Date(`${month}-01T00:00:00+07:00`));
  const defaultEventDate = month === current ? bangkokNow().date : `${month}-01`;

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <>
            <form className="grid w-full grid-cols-[1fr_auto] gap-2 sm:w-auto">
              <Input aria-label="เลือกเดือน" defaultValue={month} name="month" type="month" />
              <SubmitButton pendingText="กำลังเปิด" variant="outline">เปิดเดือน</SubmitButton>
            </form>
            <CalendarEventDrawer defaultDate={defaultEventDate} />
          </>
        }
        description={`${monthLabel} · กิจกรรม งาน วันเรียน และวันหยุดของโรงเรียน`}
        eyebrow="ปฏิทินโรงเรียน"
        title="ภาพรวมปฏิทิน"
      />

      <Card>
        <CardContent className="p-3 sm:p-4">
          <SchoolCalendarGrid cells={cells} days={calendarDays} events={calendarEvents} />
        </CardContent>
      </Card>

      <section className="space-y-4" aria-labelledby="calendar-events-title">
        <header>
          <h2 className="flex items-center gap-2 font-semibold" id="calendar-events-title"><CalendarDays className="h-5 w-5" />รายการเดือนนี้</h2>
          <p className="mt-1 text-sm text-muted-foreground">เรียงตามวันที่และเวลา รวม {events.length} รายการ</p>
        </header>
          <div className="divide-y rounded-md border bg-card px-4">
            {events.length ? events.map((event) => (
              <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between" key={event.id}>
                <div className="min-w-0">
                  <p className="font-medium">{event.title}</p>
                  <p className="text-sm text-muted-foreground">{event.event_date} {event.start_time?.slice(0, 5) ?? ""} · โดย {event.creator_name}</p>
                  {event.location ? <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-4 w-4" />{event.location}</p> : null}
                  {event.description ? <p className="mt-2 text-sm">{event.description}</p> : null}
                </div>
                {canManageCalendarEvent(user.role, user.id, Number(event.created_by_user_id)) ? (
                  <div className="flex gap-2">
                    <CalendarEventDrawer
                      defaultDate={event.event_date}
                      event={{
                        description: event.description,
                        endTime: event.end_time,
                        eventDate: event.event_date,
                        eventType: event.event_type,
                        id: event.id,
                        location: event.location,
                        startTime: event.start_time,
                        title: event.title,
                      }}
                      iconOnly
                    />
                    <InlineActionForm action={deleteCalendarEvent} errorMessage="ไม่สามารถลบกิจกรรมได้" successMessage=""><input name="eventId" type="hidden" value={event.id} /><SubmitButton aria-label="ลบกิจกรรม" pendingText="..." size="icon" variant="destructive"><Trash2 className="h-4 w-4" /></SubmitButton></InlineActionForm>
                  </div>
                ) : null}
              </div>
            )) : <p className="py-8 text-center text-sm text-muted-foreground">ยังไม่มีกิจกรรมในเดือนนี้</p>}
          </div>
      </section>

      {canManageDays ? (
        <section className="space-y-4" aria-labelledby="calendar-days-title">
          <header>
            <h2 className="font-semibold" id="calendar-days-title">จัดการวันหยุดและวันเรียนชดเชย</h2>
            <p className="mt-1 text-sm text-muted-foreground">เพิ่มหรือแก้ไขวันที่ซึ่งต่างจากปฏิทินปกติ และลบรายการที่ไม่ใช้แล้ว</p>
          </header>
          <Card>
            <CardContent className="pt-6">
              <InlineActionForm
                action={saveSchoolCalendarDay}
                className="grid gap-3 sm:grid-cols-[1fr_160px]"
                feedbackClassName="sm:col-span-2"
                successMessage="บันทึกวันในปฏิทินเรียบร้อย"
              >
                <FormField label="วันที่" required>
                  <Input name="date" required type="date" />
                </FormField>
                <FormField label="ประเภทวัน" required>
                  <Select name="dayType">
                    <option value="holiday">วันหยุด</option>
                    <option value="school_day">วันเรียน</option>
                  </Select>
                </FormField>
                <FormField className="sm:col-span-2" label="ชื่อวันหรือหมายเหตุ">
                  <Input name="title" placeholder="เช่น วันมาฆบูชา หรือเรียนชดเชย" />
                </FormField>
                <SubmitButton className="w-full sm:w-fit" pendingText="กำลังบันทึก">บันทึกปฏิทิน</SubmitButton>
              </InlineActionForm>
            </CardContent>
          </Card>
          {days.length ? (
            <div className="divide-y rounded-md border bg-card px-4">
              {days.map((day) => (
                <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between" key={day.calendar_date}>
                  <div><p className="font-medium">{day.calendar_date} · {day.day_type === "holiday" ? "วันหยุด" : "วันเรียน"}</p><p className="text-sm text-muted-foreground">{day.title ?? "-"}</p></div>
                  <InlineActionForm action={deleteSchoolCalendarDay} className="self-start sm:self-auto" errorMessage="ไม่สามารถลบวันจากปฏิทินได้" successMessage=""><input name="date" type="hidden" value={day.calendar_date} /><SubmitButton aria-label="ลบวันจากปฏิทิน" pendingText="..." size="icon" variant="destructive"><Trash2 className="h-4 w-4" /></SubmitButton></InlineActionForm>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-md border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
              ยังไม่มีวันหยุดพิเศษหรือวันเรียนชดเชยในเดือนนี้
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
