import { CalendarDays, MapPin } from "lucide-react";

import { AnnouncementFeed } from "@/components/announcement-feed";
import { CalendarMonthNavigation } from "@/components/calendar-month-navigation";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SchoolCalendarGrid } from "@/components/school-calendar-grid";
import { getCalendarAnnouncements } from "@/lib/announcement-data";
import { requireStudent } from "@/lib/auth";
import { getCalendarMonthData } from "@/lib/calendar-data";
import { formatCalendarEventDateRange } from "@/lib/calendar-event";
import { bangkokNow, monthRange } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type Props = { searchParams?: Promise<{ announcementPage?: string; announcementQ?: string; month?: string }> };

export default async function StudentCalendarPage({ searchParams }: Props) {
  const student = await requireStudent();
  const params = await searchParams;
  const current = bangkokNow().date.slice(0, 7);
  const selectedRange = monthRange(params?.month);
  const month = selectedRange ? String(params?.month) : current;
  const range = selectedRange ?? monthRange(current);
  if (!range) throw new Error("INVALID_CURRENT_MONTH");
  const announcementPage = Math.max(1, Math.min(1000, Math.trunc(Number(params?.announcementPage ?? 1)) || 1));
  const announcementQuery = String(params?.announcementQ ?? "").trim().slice(0, 100);

  const [calendar, announcements] = await Promise.all([
    getCalendarMonthData({ month, range, viewer: student }),
    getCalendarAnnouncements(student, { page: announcementPage, query: announcementQuery }),
  ]);
  const { calendarDays, calendarEvents, calendarWorkItems, cells, events } = calendar;
  const monthLabel = new Intl.DateTimeFormat("th-TH", { month: "long", year: "numeric", timeZone: "Asia/Bangkok" }).format(new Date(`${month}-01T00:00:00+07:00`));
  const now = bangkokNow();

  return (
    <div className="space-y-6">
      <PageHeader
        description={`${monthLabel} · ข่าวสาร กิจกรรม วันเรียน และวันหยุดของโรงเรียน`}
        title="ข่าวสารและปฏิทิน"
      />
      <CalendarMonthNavigation month={month} pathname="/student/calendar" />

      <AnnouncementFeed announcements={announcements.items} canManage={false} defaultStartsAt={`${now.date}T${now.time.slice(0, 5)}`} hasMore={announcements.hasMore} month={month} page={announcements.page} query={announcements.query} />

      <Card>
        <CardContent className="p-3 sm:p-4"><SchoolCalendarGrid cells={cells} days={calendarDays} events={calendarEvents} /></CardContent>
      </Card>

      <section className="space-y-4" aria-labelledby="student-calendar-events-title">
        <header><h2 className="flex items-center gap-2 font-semibold" id="student-calendar-events-title"><CalendarDays className="h-5 w-5" aria-hidden="true" />กิจกรรมเดือนนี้</h2><p className="mt-1 text-sm text-muted-foreground">เรียงตามวันที่และเวลา รวม {events.length} รายการ</p></header>
        <div className="divide-y rounded-md border bg-card px-4">
          {events.length ? events.map((event) => (
            <article className="py-4" key={event.id}>
              <h3 className="font-medium">{event.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {formatCalendarEventDateRange(event.event_date, event.end_date)}
                {event.start_time ? ` · เริ่ม ${event.start_time.slice(0, 5)} น.` : ""}
                {event.end_time ? ` · สิ้นสุด ${event.end_time.slice(0, 5)} น.` : ""}
                {` · โดย ${event.creator_name}`}
              </p>
              {event.location ? <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-4 w-4" aria-hidden="true" />{event.location}</p> : null}
              {event.description ? <details className="mt-2 text-sm"><summary className="min-h-11 cursor-pointer py-2 font-medium text-brand-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">อ่านรายละเอียด</summary><p className="whitespace-pre-line leading-6">{event.description}</p></details> : null}
            </article>
          )) : <p className="py-8 text-center text-sm text-muted-foreground">ยังไม่มีกิจกรรมในเดือนนี้</p>}
        </div>
      </section>

      {calendarWorkItems.length ? <section className="space-y-4" aria-labelledby="student-calendar-work-title"><header><h2 className="flex items-center gap-2 font-semibold" id="student-calendar-work-title"><CalendarDays className="h-5 w-5" />งานของโรงเรียนเดือนนี้</h2><p className="mt-1 text-sm text-muted-foreground">รวม {calendarWorkItems.length} งาน</p></header><div className="divide-y rounded-md border bg-card px-4">{calendarWorkItems.map((item) => <article className="py-4" key={item.id}><h3 className="font-medium">{item.title}</h3><p className="mt-1 text-sm text-muted-foreground">{formatCalendarEventDateRange(item.eventDate,item.endDate)} · {item.creatorName}</p>{item.description ? <p className="mt-2 whitespace-pre-line text-sm leading-6">{item.description}</p> : null}</article>)}</div></section> : null}
    </div>
  );
}
