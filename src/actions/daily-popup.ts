"use server";

import type { RowDataPacket } from "mysql2";

import { announcementTargetAudienceFor } from "@/lib/announcements";
import { requireRole, requireUser, type CurrentSessionUser } from "@/lib/auth";
import { workReadScope } from "@/lib/work-access-sql";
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
  const workIds = validIds(calendarEventIdsInput.filter((id) => id < 0).map((id) => -id), 500);
  if (workIds.length && user.accountType === "staff") await requireRole(["admin", "executive", "teacher", "trainee"]);
  if (!announcementIds.length && !calendarEventIds.length && !workIds.length) return;

  const today = bangkokNow().date;
  await withTransaction(async (connection) => {
    if (workIds.length && user.accountType === "staff") {
      const [work] = await connection.execute<RowDataPacket[]>(`SELECT w.id FROM work_items w WHERE w.id IN (${workIds.join(",")}) AND w.is_hidden=0 AND w.show_on_calendar=1 AND w.starts_on<=:today AND COALESCE(w.ends_on,w.starts_on)>=:today AND ${workReadScope(user.role)}`, { today, actorId: user.id });
      for (const item of work) await connection.execute(`INSERT IGNORE INTO work_item_daily_dismissals(work_item_id,staff_user_id,dismissed_on) VALUES(:id,:actorId,:today)`, { id: item.id, actorId: user.id, today });
    }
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
