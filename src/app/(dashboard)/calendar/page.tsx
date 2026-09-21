import { CalendarDays, MapPin, Trash2 } from "lucide-react";
import Link from "next/link";

import { deleteCalendarEvent, deleteSchoolCalendarDay } from "@/actions/calendar";
import { saveSchoolCalendarDay } from "@/actions/settings";
import { AnnouncementFeed } from "@/components/announcement-feed";
import { CalendarEventDrawer } from "@/components/calendar-event-drawer";
import { CalendarMonthNavigation } from "@/components/calendar-month-navigation";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { InlineActionForm } from "@/components/inline-action-form";
import { Card, CardContent } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SchoolCalendarGrid } from "@/components/school-calendar-grid";
import { ThaiDateInput } from "@/components/thai-date-input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { WorkSectionNav } from "@/components/work-section-nav";
import { requireRole } from "@/lib/auth";
import { getCalendarAnnouncements } from "@/lib/announcement-data";
import { canManageAnnouncements } from "@/lib/announcements";
import { canManageCalendarEvent, canManageSchoolCalendar } from "@/lib/calendar-access";
import { getCalendarMonthData } from "@/lib/calendar-data";
import { formatCalendarEventDateRange } from "@/lib/calendar-event";
import { bangkokNow, monthRange } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type Props = { searchParams?: Promise<{ announcementPage?: string; announcementQ?: string; month?: string }> };

export default async function CalendarPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const params = await searchParams;
  const current = bangkokNow().date.slice(0, 7);
  const selectedRange = monthRange(params?.month);
  const selectedMonth = selectedRange ? String(params?.month) : current;
  const range = selectedRange ?? monthRange(current);
  if (!range) throw new Error("INVALID_CURRENT_MONTH");
  const month = selectedMonth;
  const announcementPage = Math.max(1, Math.min(1000, Math.trunc(Number(params?.announcementPage ?? 1)) || 1));
  const announcementQuery = String(params?.announcementQ ?? "").trim().slice(0, 100);
  const canManageDays = canManageSchoolCalendar(user.role);

  const [calendar, announcements] = await Promise.all([
    getCalendarMonthData({
      canEditEvent: (creatorId) => canManageCalendarEvent(user.role, user.id, creatorId),
      month,
      range,
      viewer: user,
    }),
    getCalendarAnnouncements(user, { page: announcementPage, query: announcementQuery }),
  ]);
  const { calendarDays, calendarEvents, calendarWorkItems, cells, days, events } = calendar;
  const monthLabel = new Intl.DateTimeFormat("th-TH", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(new Date(`${month}-01T00:00:00+07:00`));
  const defaultEventDate = month === current ? bangkokNow().date : `${month}-01`;
  const now = bangkokNow();
  const defaultAnnouncementStartsAt = `${now.date}T${now.time.slice(0, 5)}`;

  return (
    <div className="space-y-6">
      <WorkSectionNav activeHref="/calendar" role={user.role} />
      <PageHeader
        actions={<CalendarEventDrawer defaultDate={defaultEventDate} />}
        description={`${monthLabel} · กิจกรรม งาน วันเรียน และวันหยุดของโรงเรียน`}
        title="ปฏิทินโรงเรียน"
      />
      <CalendarMonthNavigation month={month} pathname="/calendar" />

      <AnnouncementFeed
        announcements={announcements.items}
        canManage={canManageAnnouncements(user.role)}
        defaultStartsAt={defaultAnnouncementStartsAt}
        hasMore={announcements.hasMore}
        month={month}
        page={announcements.page}
        query={announcements.query}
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
                  <p className="text-sm text-muted-foreground">
                    {formatCalendarEventDateRange(event.event_date, event.end_date)}
                    {event.start_time ? ` · เริ่ม ${event.start_time.slice(0, 5)} น.` : ""}
                    {event.end_time ? ` · สิ้นสุด ${event.end_time.slice(0, 5)} น.` : ""}
                    {` · โดย ${event.creator_name}`}
                  </p>
                  {event.location ? <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-4 w-4" />{event.location}</p> : null}
                  {event.description ? <details className="mt-2 text-sm"><summary className="min-h-11 cursor-pointer py-2 font-medium text-brand-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">อ่านรายละเอียด</summary><p className="whitespace-pre-line leading-6">{event.description}</p></details> : null}
                </div>
                {canManageCalendarEvent(user.role, user.id, Number(event.created_by_user_id)) ? (
                  <div className="flex gap-2">
                    <CalendarEventDrawer
                      defaultDate={event.event_date}
                      event={{
                        description: event.description,
                        endDate: event.end_date,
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
                    <InlineActionForm action={deleteCalendarEvent} errorMessage="ไม่สามารถลบกิจกรรมได้" successMessage=""><input name="eventId" type="hidden" value={event.id} /><ConfirmSubmitButton aria-label={`ลบกิจกรรม ${event.title}`} confirmMessage={`ยืนยันลบกิจกรรม “${event.title}” ใช่ไหม`} pendingText="กำลังลบ" size="icon" variant="destructive"><Trash2 className="h-4 w-4" /></ConfirmSubmitButton></InlineActionForm>
                  </div>
                ) : null}
              </div>
            )) : <p className="py-8 text-center text-sm text-muted-foreground">ยังไม่มีกิจกรรมในเดือนนี้</p>}
          </div>
      </section>

      {calendarWorkItems.length ? (
        <section className="space-y-4" aria-labelledby="calendar-work-title">
          <header><h2 className="flex items-center gap-2 font-semibold" id="calendar-work-title"><CalendarDays className="h-5 w-5" />งานที่แสดงในปฏิทิน</h2><p className="mt-1 text-sm text-muted-foreground">รวม {calendarWorkItems.length} งานในเดือนนี้</p></header>
          <div className="divide-y rounded-md border bg-card px-4">
            {calendarWorkItems.map((item) => <Link className="block py-4 hover:text-brand-foreground" href={`/work/${-item.id}`} key={item.id}><p className="font-medium">{item.title}</p><p className="mt-1 text-sm text-muted-foreground">{formatCalendarEventDateRange(item.eventDate,item.endDate)} · {item.creatorName}</p></Link>)}
          </div>
        </section>
      ) : null}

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
                  <ThaiDateInput name="date" required />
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
                  <div><p className="font-medium">{formatCalendarEventDateRange(day.calendar_date, null)} · {day.day_type === "holiday" ? "วันหยุด" : "วันเรียน"}</p><p className="text-sm text-muted-foreground">{day.title ?? "-"}</p></div>
                  <InlineActionForm action={deleteSchoolCalendarDay} className="self-start sm:self-auto" errorMessage="ไม่สามารถลบวันจากปฏิทินได้" successMessage=""><input name="date" type="hidden" value={day.calendar_date} /><ConfirmSubmitButton aria-label={`ลบวันจากปฏิทิน ${formatCalendarEventDateRange(day.calendar_date, null)}`} confirmMessage="ยืนยันลบวันหยุดหรือวันเรียนชดเชยนี้ใช่ไหม" pendingText="กำลังลบ" size="icon" variant="destructive"><Trash2 className="h-4 w-4" /></ConfirmSubmitButton></InlineActionForm>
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
