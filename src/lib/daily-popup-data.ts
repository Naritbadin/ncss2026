import type { RowDataPacket } from "mysql2";

import type { CurrentSessionUser } from "@/lib/auth";
import { calendarEventDayNumber, calendarEventTotalDays } from "@/lib/calendar-event";
import { db } from "@/lib/db";
import { bangkokNow } from "@/lib/school-time";

export type PopupCalendarEvent = {
  id: number;
  title: string;
  description: string | null;
  location: string | null;
  eventType: "activity" | "work" | "meeting" | "other";
  startTime: string | null;
  endTime: string | null;
  dayNumber: number;
  totalDays: number;
};

type PopupCalendarEventRow = RowDataPacket & {
  id: number;
  title: string;
  description: string | null;
  location: string | null;
  event_type: PopupCalendarEvent["eventType"];
  start_time: string | null;
  end_time: string | null;
  event_date: string;
  end_date: string | null;
};

export async function getPopupCalendarEvents(user: CurrentSessionUser) {
  const today = bangkokNow().date;
  const accountJoin = user.accountType === "student"
    ? "d.student_account_id=:accountId"
    : "d.staff_user_id=:accountId";
  const [rows] = await db.execute<PopupCalendarEventRow[]>(
    `SELECT e.id,e.title,e.description,e.location,e.event_type,
            DATE_FORMAT(e.event_date,'%Y-%m-%d') event_date,
            DATE_FORMAT(e.end_date,'%Y-%m-%d') end_date,
            TIME_FORMAT(e.start_time,'%H:%i') start_time,
            TIME_FORMAT(e.end_time,'%H:%i') end_time
     FROM school_calendar_events e
     LEFT JOIN calendar_event_daily_dismissals d
       ON d.calendar_event_id=e.id AND d.dismissed_on=:today AND ${accountJoin}
     WHERE e.event_date<=:today
       AND COALESCE(e.end_date,e.event_date)>=:today
       AND d.id IS NULL
     ORDER BY e.start_time IS NOT NULL,e.start_time,e.id`,
    { accountId: user.id, today },
  );
  return rows.map((row): PopupCalendarEvent => {
    const totalDays = calendarEventTotalDays(row.event_date, row.end_date);
    return {
      dayNumber: calendarEventDayNumber(row.event_date, row.end_date, today) ?? 1,
      description: row.description,
      endTime: row.end_time,
      eventType: row.event_type,
      id: Number(row.id),
      location: row.location,
      startTime: row.start_time,
      title: row.title,
      totalDays,
    };
  });
}
