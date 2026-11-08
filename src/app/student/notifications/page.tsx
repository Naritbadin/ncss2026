import { AnnouncementFeed } from "@/components/announcement-feed";
import { NotificationInbox } from "@/components/notification-inbox";
import { getAnnouncements } from "@/lib/announcement-data";
import { requireStudent } from "@/lib/auth";
import { getNotificationInbox, getNotificationPreferences, notificationAccount } from "@/lib/notifications";
import { bangkokNow } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type Props = { searchParams?: Promise<{ announcementPage?: string; announcementQ?: string; notificationPage?: string }> };

export default async function StudentNotificationsPage({ searchParams }: Props) {
  const user = await requireStudent();
  const params = await searchParams;
  const account = notificationAccount(user);
  const [inbox, preferences, announcements] = await Promise.all([
    getNotificationInbox(account, Number(params?.notificationPage)), getNotificationPreferences(account),
    getAnnouncements(user, { page: Number(params?.announcementPage), query: params?.announcementQ }),
  ]);
  const now = bangkokNow();
  return <NotificationInbox accountType="student" items={inbox.items} hasMore={inbox.hasMore} page={inbox.page} announcementPage={announcements.page} announcementQuery={announcements.query} preferences={preferences} announcementFeed={
    <AnnouncementFeed announcements={announcements.items} canManage={false} defaultStartsAt={`${now.date}T${now.time.slice(0, 5)}`} hasMore={announcements.hasMore} page={announcements.page} query={announcements.query} />
  } />;
}
