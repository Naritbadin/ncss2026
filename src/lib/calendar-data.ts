import type { RowDataPacket } from "mysql2";

import type { CalendarGridDay, CalendarGridEvent } from "@/components/school-calendar-grid";
import { calendarMonthCells } from "@/lib/calendar-month";
import { db } from "@/lib/db";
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

type CalendarMonthOptions = {
  month: string;
  range: { start: string; end: string };
  canEditEvent?: (creatorId: number) => boolean;
};

export async function getCalendarMonthData({ month, range, canEditEvent }: CalendarMonthOptions) {
  const [[events], [days]] = await Promise.all([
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
  ]);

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
  const calendarEvents: CalendarGridEvent[] = events.map((event) => ({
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

  return { calendarDays, calendarEvents, cells, days, events };
}
