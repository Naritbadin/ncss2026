import type { RowDataPacket } from "mysql2";

import type { CalendarGridDay, CalendarGridEvent } from "@/components/school-calendar-grid";
import { calendarMonthCells } from "@/lib/calendar-month";
import { toCalendarWorkItemEvent } from "@/lib/calendar-work-items";
import type { CurrentSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { workReadScope } from "@/lib/work-access-sql";
import { isWeekend } from "@/lib/school-time";

export type CalendarEventRecord = RowDataPacket & {
  id: number;
  event_date: string;
  end_date: string | null;
  start_time: string | null;
  end_time: string | null;
  title: string;
  description: string | null;
  location: string | null;
  event_type: string;
  created_by_user_id: number;
  creator_name: string;
};

export type CalendarDayRecord = RowDataPacket & {
  calendar_date: string;
  day_type: "school_day" | "holiday";
  title: string | null;
};

type CalendarWorkItemRecord = RowDataPacket & {
  details: string | null;
  end_date: string | null;
  end_time: string | null;
  group_name: string;
  id: number;
  is_hidden: number;
  show_on_calendar: number;
  start_date: string | null;
  start_time: string | null;
  title: string;
};

type CalendarMonthOptions = {
  month: string;
  range: { start: string; end: string };
  viewer: CurrentSessionUser;
  canEditEvent?: (creatorId: number) => boolean;
};

export async function getCalendarMonthData({ month, range, viewer, canEditEvent }: CalendarMonthOptions) {
  const workScope = viewer.accountType === "staff" ? workReadScope(viewer.role) : "FALSE";
  const [eventsResult, daysResult, workItemsResult] = await Promise.all([
    db.execute<CalendarEventRecord[]>(
      `SELECT e.id,DATE_FORMAT(e.event_date,'%Y-%m-%d') event_date,
              DATE_FORMAT(e.end_date,'%Y-%m-%d') end_date,e.start_time,e.end_time,
              e.title,e.description,e.location,e.event_type,e.created_by_user_id,
              CONCAT(u.prefix,u.firstname,' ',u.lastname) creator_name
       FROM school_calendar_events e INNER JOIN users u ON u.id=e.created_by_user_id
       WHERE e.event_date<:end AND COALESCE(e.end_date,e.event_date)>=:start
       ORDER BY e.event_date,e.start_time IS NOT NULL,e.start_time,e.id`,
      range,
    ),
    db.execute<CalendarDayRecord[]>(
      `SELECT DATE_FORMAT(calendar_date,'%Y-%m-%d') calendar_date,day_type,title
       FROM school_calendar WHERE calendar_date>=:start AND calendar_date<:end`,
      range,
    ),
    db.execute<CalendarWorkItemRecord[]>(
      `SELECT w.id,w.title,w.details,DATE_FORMAT(w.starts_on,'%Y-%m-%d') start_date,
              DATE_FORMAT(w.ends_on,'%Y-%m-%d') end_date,
              TIME_FORMAT(w.start_time,'%H:%i') start_time,
              TIME_FORMAT(w.end_time,'%H:%i') end_time,
              w.show_on_calendar,w.is_hidden,g.name_th group_name
       FROM work_items w
       INNER JOIN work_groups g ON g.id=w.work_group_id
       WHERE w.show_on_calendar=1 AND w.is_hidden=0
         AND w.starts_on<:end AND COALESCE(w.ends_on,w.starts_on)>=:start
         AND ${workScope}
       ORDER BY w.starts_on,w.start_time IS NOT NULL,w.start_time,w.id`,
      { ...range, actorId: viewer.accountType === "staff" ? viewer.id : 0 },
    ),
  ]);
  const [events] = eventsResult;
  const [days] = daysResult;
  const [workItems] = workItemsResult;

  const cells = calendarMonthCells(month);
  const dayMap = new Map(days.map((day) => [day.calendar_date, day]));
  const calendarDays: CalendarGridDay[] = cells
    .filter((date): date is string => Boolean(date))
    .map((date) => {
      const override = dayMap.get(date);
      return {
        date,
        holiday: override?.day_type === "holiday" || (!override && isWeekend(date)),
        schoolDay: override?.day_type === "school_day",
        title: override?.title ?? null,
      };
    });
  const schoolEvents: CalendarGridEvent[] = events.map((event) => ({
    canEdit: canEditEvent?.(Number(event.created_by_user_id)) ?? false,
    creatorName: event.creator_name,
    description: event.description,
    endDate: event.end_date,
    endTime: event.end_time,
    eventDate: event.event_date,
    eventType: event.event_type,
    id: Number(event.id),
    location: event.location,
    startTime: event.start_time,
    title: event.title,
  }));
  const calendarWorkItems: CalendarGridEvent[] = workItems.flatMap((item) => {
    const event = toCalendarWorkItemEvent({
      details: item.details,
      endDate: item.end_date,
      endTime: item.end_time,
      groupName: item.group_name,
      id: Number(item.id),
      isHidden: Boolean(item.is_hidden),
      showOnCalendar: Boolean(item.show_on_calendar),
      startDate: item.start_date,
      startTime: item.start_time,
      title: item.title,
    });
    return event ? [event] : [];
  });
  const calendarEvents = [...schoolEvents, ...calendarWorkItems].sort((a, b) =>
    a.eventDate.localeCompare(b.eventDate)
      || Number(Boolean(a.startTime)) - Number(Boolean(b.startTime))
      || (a.startTime ?? "").localeCompare(b.startTime ?? "")
      || a.id - b.id,
  );

  return { calendarDays, calendarEvents, calendarWorkItems, cells, days, events };
}
