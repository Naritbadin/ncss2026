import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { cookies } from "next/headers";
import { sendNotification } from "web-push";

import { db } from "@/lib/db";
import { activeStaffOnDateSql } from "@/lib/staff-roster";
import { bangkokNow } from "@/lib/school-time";

export type NotificationAccount = { accountType: "staff" | "student"; accountId: number };
export type NotificationCategory = "check_in" | "homeroom" | "check_out" | "morning_summary" | "announcement";

export type InboxNotification = RowDataPacket & {
  id: number;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string;
  created_at: string;
  read_at: string | null;
};

type PreferenceRow = RowDataPacket & {
  reminders_enabled: number;
  summaries_enabled: number;
  announcements_enabled: number;
};

type DeliveryRow = RowDataPacket & {
  id: number;
  subscription_id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  title: string;
  body: string;
  href: string;
  notification_id: number;
};

export function notificationAccount(user: { accountType: "staff" | "student"; id: number }): NotificationAccount {
  return { accountType: user.accountType, accountId: user.id };
}

const NOTIFICATION_PAGE_SIZE = 10;

export async function getNotificationInbox(account: NotificationAccount, requestedPage = 1) {
  const page = Math.max(1, Math.min(1000, Math.trunc(Number(requestedPage)) || 1));
  const offset = (page - 1) * NOTIFICATION_PAGE_SIZE;
  const [rows] = await db.execute<InboxNotification[]>(
    `SELECT id,category,title,body,href,
            DATE_FORMAT(created_at,'%Y-%m-%d %H:%i:%s') created_at,
            DATE_FORMAT(read_at,'%Y-%m-%d %H:%i:%s') read_at
     FROM notifications
     WHERE account_type=:accountType AND account_id=:accountId
     ORDER BY created_at DESC,id DESC
     LIMIT ${NOTIFICATION_PAGE_SIZE + 1} OFFSET ${offset}`, account,
  );
  return { hasMore: rows.length > NOTIFICATION_PAGE_SIZE, items: rows.slice(0, NOTIFICATION_PAGE_SIZE), page };
}

export async function getUnreadNotificationCount(account: NotificationAccount) {
  const token = (await cookies()).get("ncss_push_device")?.value;
  if (token) {
    await db.execute(
      `UPDATE push_subscriptions SET last_seen_at=NOW()
       WHERE device_token=:token AND account_type=:accountType AND account_id=:accountId
         AND disabled_at IS NULL AND last_seen_at<DATE_SUB(NOW(),INTERVAL 1 DAY)`,
      { ...account, token },
    );
  }
  const [rows] = await db.execute<(RowDataPacket & { count: number })[]>(
    `SELECT COUNT(*) count FROM notifications
     WHERE account_type=:accountType AND account_id=:accountId AND read_at IS NULL`, account,
  );
  return Number(rows[0]?.count ?? 0);
}

export async function getNotificationPreferences(account: NotificationAccount) {
  const [rows] = await db.execute<PreferenceRow[]>(
    `SELECT reminders_enabled,summaries_enabled,announcements_enabled
     FROM notification_preferences WHERE account_type=:accountType AND account_id=:accountId`, account,
  );
  return {
    reminders: rows[0] ? Boolean(rows[0].reminders_enabled) : true,
    summaries: rows[0] ? Boolean(rows[0].summaries_enabled) : true,
    announcements: rows[0] ? Boolean(rows[0].announcements_enabled) : true,
  };
}

export async function recordNotification(input: NotificationAccount & {
  category: NotificationCategory;
  dedupeKey: string;
  title: string;
  body: string;
  href: string;
}) {
  const [result] = await db.execute<ResultSetHeader>(
    `INSERT INTO notifications(account_type,account_id,category,dedupe_key,title,body,href)
     VALUES(:accountType,:accountId,:category,:dedupeKey,:title,:body,:href)
     ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)`, input,
  );
  const preferenceColumn = input.category === "announcement"
    ? "announcements_enabled"
    : input.category === "morning_summary" ? "summaries_enabled" : "reminders_enabled";
  await db.execute(
    `INSERT IGNORE INTO notification_deliveries(notification_id,subscription_id)
     SELECT :notificationId,ps.id FROM push_subscriptions ps
     LEFT JOIN notification_preferences np ON np.account_type=ps.account_type AND np.account_id=ps.account_id
     WHERE ps.account_type=:accountType AND ps.account_id=:accountId AND ps.disabled_at IS NULL
       AND COALESCE(np.${preferenceColumn},1)=1`,
    { notificationId: result.insertId, accountType: input.accountType, accountId: input.accountId },
  );
  return result.insertId;
}

export async function deliverPendingNotifications() {
  const publicKey = process.env.PUSH_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.PUSH_VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.PUSH_VAPID_SUBJECT?.trim();
  const announcements = await dispatchAnnouncementNotifications();
  if (!publicKey || !privateKey || !subject) return { configured: false, announcements, attempted: 0, sent: 0 };
  const vapidDetails = { subject, publicKey, privateKey };

  const [rows] = await db.execute<DeliveryRow[]>(
    `SELECT nd.id,nd.subscription_id,nd.notification_id,ps.endpoint,ps.p256dh,ps.auth,
            n.title,n.body,n.href
     FROM notification_deliveries nd
     INNER JOIN notifications n ON n.id=nd.notification_id
     INNER JOIN push_subscriptions ps ON ps.id=nd.subscription_id
     LEFT JOIN notification_preferences np ON np.account_type=n.account_type AND np.account_id=n.account_id
     WHERE nd.status='pending' AND nd.next_attempt_at<=NOW() AND nd.attempts<3
       AND ps.disabled_at IS NULL AND ps.last_seen_at>=DATE_SUB(NOW(),INTERVAL 30 DAY)
       AND ps.account_type=n.account_type AND ps.account_id=n.account_id
       AND (
         (n.account_type='staff' AND EXISTS (
           SELECT 1 FROM users u LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
           WHERE u.id=n.account_id AND u.deleted_at IS NULL
             AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
         )) OR
         (n.account_type='student' AND EXISTS (
           SELECT 1 FROM student_accounts sa
           INNER JOIN students s ON s.id=sa.student_id
           WHERE sa.id=n.account_id AND sa.locked_at IS NULL AND s.deleted_at IS NULL
             AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
             AND EXISTS (SELECT 1 FROM student_enrollments se
               INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
               WHERE se.student_id=s.id AND se.status='กำลังศึกษา')
         ))
       )
       AND (CASE n.category
         WHEN 'announcement' THEN COALESCE(np.announcements_enabled,1)
         WHEN 'morning_summary' THEN COALESCE(np.summaries_enabled,1)
         ELSE COALESCE(np.reminders_enabled,1)
       END)=1
     ORDER BY nd.id LIMIT 100`,
  );
  async function deliver(row: DeliveryRow) {
    try {
      await sendNotification(
        { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
        JSON.stringify({ title: row.title, body: row.body, href: row.href, id: row.notification_id }),
        { vapidDetails, TTL: 3600, timeout: 10_000 },
      );
      await db.execute(
        `UPDATE notification_deliveries SET status='sent',sent_at=NOW(),attempts=attempts+1 WHERE id=:id`,
        { id: row.id },
      );
      return true;
    } catch (error) {
      const status = typeof error === "object" && error !== null && "statusCode" in error
        ? Number(error.statusCode) : 0;
      if (status === 404 || status === 410) {
        await db.execute(`UPDATE push_subscriptions SET disabled_at=NOW() WHERE id=:id`, { id: row.subscription_id });
      }
      await db.execute(
        `UPDATE notification_deliveries
         SET attempts=attempts+1,status=IF(attempts>=2 OR :terminal=1,'failed','pending'),
             next_attempt_at=DATE_ADD(NOW(),INTERVAL 5 MINUTE),last_error=:error
         WHERE id=:id`,
        { id: row.id, terminal: status === 404 || status === 410 ? 1 : 0, error: status ? `HTTP_${status}` : "NETWORK" },
      );
      return false;
    }
  }
  let sent = 0;
  for (let offset = 0; offset < rows.length; offset += 10) {
    const results = await Promise.all(rows.slice(offset, offset + 10).map(deliver));
    sent += results.filter(Boolean).length;
  }
  return { configured: true, announcements, attempted: rows.length, sent };
}

export async function dispatchAnnouncementNotifications() {
  const [announcements] = await db.execute<(RowDataPacket & {
    id: number; title: string; body: string; audience: "all" | "staff" | "students";
  })[]>(
    `SELECT id,title,body,audience FROM announcements
     WHERE status='published' AND push_enabled=1 AND push_processed_at IS NULL
       AND starts_at<=NOW() AND (ends_at IS NULL OR ends_at>=NOW())
     ORDER BY id LIMIT 10`,
  );
  let completed = 0;
  for (const announcement of announcements) {
    const accountTypes: NotificationAccount["accountType"][] = announcement.audience === "all"
      ? ["staff", "student"] : [announcement.audience === "staff" ? "staff" : "student"];
    for (const accountType of accountTypes) {
      const [recipients] = accountType === "staff"
        ? await db.execute<(RowDataPacket & { id: number })[]>(
          `SELECT u.id FROM users u LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
           WHERE u.deleted_at IS NULL AND ${activeStaffOnDateSql("today")}`,
          { today: bangkokNow().date },
        )
        : await db.execute<(RowDataPacket & { id: number })[]>(
          `SELECT sa.id FROM student_accounts sa
           INNER JOIN students s ON s.id=sa.student_id
           WHERE sa.locked_at IS NULL AND s.deleted_at IS NULL
             AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
             AND EXISTS (SELECT 1 FROM student_enrollments se
               INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
               WHERE se.student_id=s.id AND se.status='กำลังศึกษา')`,
        );
      for (const recipient of recipients) {
        await recordNotification({
          accountType, accountId: recipient.id, category: "announcement",
          dedupeKey: `announcement:${announcement.id}:${accountType}:${recipient.id}`,
          title: announcement.title,
          body: announcement.body.slice(0, 255),
          href: accountType === "staff" ? "/notifications#announcements" : "/student/notifications#announcements",
        });
      }
    }
    await db.execute(`UPDATE announcements SET push_processed_at=NOW() WHERE id=:id AND push_processed_at IS NULL`,
      { id: announcement.id });
    completed++;
  }
  return completed;
}
