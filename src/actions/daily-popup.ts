"use server";

import type { RowDataPacket } from "mysql2";

import { announcementTargetAudienceFor } from "@/lib/announcements";
import { requireUser, type CurrentSessionUser } from "@/lib/auth";
import { withTransaction } from "@/lib/db-transaction";
import { bangkokNow } from "@/lib/school-time";

function validIds(ids: number[], maximum?: number) {
  const valid = [...new Set(ids)].filter((id) => Number.isSafeInteger(id) && id > 0);
  return maximum && valid.length > maximum ? [] : valid;
}

function dismissalValues(ids: number[], user: CurrentSessionUser, today: string) {
  return ids.map((id) => user.accountType === "student"
    ? [id, null, user.id, today]
    : [id, user.id, null, today]);
}

export async function dismissDailyPopupForToday(announcementIdsInput: number[], calendarEventIdsInput: number[]) {
  const user = await requireUser();
  const announcementIds = validIds(announcementIdsInput, 20);
  const calendarEventIds = validIds(calendarEventIdsInput);
  if (!announcementIds.length && !calendarEventIds.length) return;

  const today = bangkokNow().date;
  await withTransaction(async (connection) => {
    if (announcementIds.length) {
      const placeholders = announcementIds.map(() => "?").join(",");
      const [rows] = await connection.query<RowDataPacket[]>(
        `SELECT id FROM announcements
         WHERE id IN (${placeholders})
           AND status='published'
           AND starts_at<=NOW()
           AND (ends_at IS NULL OR ends_at>=NOW())
           AND audience IN ('all',?)`,
        [...announcementIds, announcementTargetAudienceFor(user.accountType)],
      );
      const values = dismissalValues(rows.map((row) => Number(row.id)), user, today);
      if (values.length) {
        await connection.query(
          `INSERT IGNORE INTO announcement_daily_dismissals
            (announcement_id,staff_user_id,student_account_id,dismissed_on) VALUES ?`,
          [values],
        );
      }
    }

    if (calendarEventIds.length) {
      const placeholders = calendarEventIds.map(() => "?").join(",");
      const [rows] = await connection.query<RowDataPacket[]>(
        `SELECT id FROM school_calendar_events
         WHERE id IN (${placeholders})
           AND event_date<=?
           AND COALESCE(end_date,event_date)>=?`,
        [...calendarEventIds, today, today],
      );
      const values = dismissalValues(rows.map((row) => Number(row.id)), user, today);
      if (values.length) {
        await connection.query(
          `INSERT IGNORE INTO calendar_event_daily_dismissals
            (calendar_event_id,staff_user_id,student_account_id,dismissed_on) VALUES ?`,
          [values],
        );
      }
    }
  });
}
