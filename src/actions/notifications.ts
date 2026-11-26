"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { notificationAccount } from "@/lib/notifications";

function notificationPath(accountType: "staff" | "student") {
  return accountType === "student" ? "/student/notifications" : "/notifications";
}

export async function markNotificationRead(formData: FormData) {
  const user = await requireUser();
  const id = Number(formData.get("notificationId"));
  if (!Number.isSafeInteger(id) || id < 1) return;
  await db.execute<ResultSetHeader>(
    `UPDATE notifications SET read_at=COALESCE(read_at,NOW())
     WHERE id=:id AND account_type=:accountType AND account_id=:accountId`,
    { ...notificationAccount(user), id },
  );
  revalidatePath(notificationPath(user.accountType));
}

export async function markAllNotificationsRead() {
  const user = await requireUser();
  await db.execute<ResultSetHeader>(
    `UPDATE notifications SET read_at=NOW()
     WHERE account_type=:accountType AND account_id=:accountId AND read_at IS NULL`,
    notificationAccount(user),
  );
  revalidatePath(notificationPath(user.accountType));
}

export async function deleteReadNotification(formData: FormData) {
  const user = await requireUser();
  const id = Number(formData.get("notificationId"));
  if (!Number.isSafeInteger(id) || id < 1) return;
  await db.execute<ResultSetHeader>(
    `DELETE FROM notifications
     WHERE id=:id AND account_type=:accountType AND account_id=:accountId AND read_at IS NOT NULL`,
    { ...notificationAccount(user), id },
  );
  revalidatePath(notificationPath(user.accountType));
}

export async function deleteAllReadNotifications(formData: FormData) {
  const user = await requireUser();
  await db.execute<ResultSetHeader>(
    `DELETE FROM notifications
     WHERE account_type=:accountType AND account_id=:accountId AND read_at IS NOT NULL`,
    notificationAccount(user),
  );
  revalidatePath(notificationPath(user.accountType));
  const params = new URLSearchParams();
  const announcementQuery = formData.get("announcementQ");
  const announcementPage = Number(formData.get("announcementPage"));
  if (typeof announcementQuery === "string" && announcementQuery.length <= 100 && announcementQuery) {
    params.set("announcementQ", announcementQuery);
  }
  if (Number.isSafeInteger(announcementPage) && announcementPage > 1 && announcementPage <= 1000) {
    params.set("announcementPage", String(announcementPage));
  }
  const query = params.toString();
  redirect(`${notificationPath(user.accountType)}${query ? `?${query}` : ""}#notification-list-title`);
}

export async function openNotification(formData: FormData) {
  const user = await requireUser();
  const id = Number(formData.get("notificationId"));
  if (!Number.isSafeInteger(id) || id < 1) return;
  const account = notificationAccount(user);
  const [rows] = await db.execute<(RowDataPacket & { href: string })[]>(
    `SELECT href FROM notifications WHERE id=:id AND account_type=:accountType AND account_id=:accountId LIMIT 1`,
    { ...account, id },
  );
  const href = rows[0]?.href;
  if (!href || !/^\/(?!\/)[A-Za-z0-9/?#=&%._-]+$/.test(href)) return;
  await db.execute(
    `UPDATE notifications SET read_at=COALESCE(read_at,NOW())
     WHERE id=:id AND account_type=:accountType AND account_id=:accountId`,
    { ...account, id },
  );
  revalidatePath(notificationPath(user.accountType));
  redirect(href);
}

export async function updateNotificationPreferences(formData: FormData) {
  const user = await requireUser();
  const reminders = user.accountType === "staff" && formData.get("reminders") === "on" ? 1 : 0;
  const summaries = user.accountType === "staff" && formData.get("summaries") === "on" ? 1 : 0;
  const announcements = formData.get("announcements") === "on" ? 1 : 0;
  await db.execute(
    `INSERT INTO notification_preferences(account_type,account_id,reminders_enabled,summaries_enabled,announcements_enabled)
     VALUES(:accountType,:accountId,:reminders,:summaries,:announcements)
     ON DUPLICATE KEY UPDATE reminders_enabled=VALUES(reminders_enabled),
       summaries_enabled=VALUES(summaries_enabled),announcements_enabled=VALUES(announcements_enabled)`,
    { ...notificationAccount(user), reminders, summaries, announcements },
  );
  if (!reminders || !summaries || !announcements) {
    await db.execute(
      `UPDATE notification_deliveries nd
       INNER JOIN notifications n ON n.id=nd.notification_id
       INNER JOIN push_subscriptions ps ON ps.id=nd.subscription_id
       SET nd.status='failed',nd.last_error='PREFERENCE_DISABLED'
       WHERE n.account_type=:accountType AND n.account_id=:accountId
         AND ps.account_type=:accountType AND ps.account_id=:accountId
         AND nd.status='pending'
         AND ((n.category IN ('check_in','check_out','homeroom') AND :reminders=0)
           OR (n.category='morning_summary' AND :summaries=0)
           OR (n.category='announcement' AND :announcements=0))`,
      { ...notificationAccount(user), reminders, summaries, announcements },
    );
  }
  revalidatePath(notificationPath(user.accountType));
}
