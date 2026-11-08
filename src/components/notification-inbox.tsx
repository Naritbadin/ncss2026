import { Bell, Check, Settings2 } from "lucide-react";

import { markNotificationRead, openNotification, updateNotificationPreferences } from "@/actions/notifications";
import { PushNotificationControl } from "@/components/push-notification-control";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import type { InboxNotification } from "@/lib/notifications";
import { formatThaiDateTime } from "@/lib/school-time";

export function NotificationInbox({
  announcementFeed,
  announcementPage,
  announcementQuery,
  hasMore,
  items,
  page,
  preferences,
  accountType,
}: {
  announcementFeed: React.ReactNode;
  announcementPage: number;
  announcementQuery: string;
  hasMore: boolean;
  items: InboxNotification[];
  page: number;
  preferences: { reminders: boolean; summaries: boolean; announcements: boolean };
  accountType: "staff" | "student";
}) {
  function pageHref(nextPage: number) {
    const params = new URLSearchParams();
    if (announcementQuery) params.set("announcementQ", announcementQuery);
    if (announcementPage > 1) params.set("announcementPage", String(announcementPage));
    if (nextPage > 1) params.set("notificationPage", String(nextPage));
    const query = params.toString();
    return `${query ? `?${query}` : ""}#notification-list-title`;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="การแจ้งเตือน" description="เรื่องที่ต้องติดตามและข่าวสำคัญ อ่านย้อนหลังได้จากหน้านี้" />
      {announcementFeed}
      <section aria-labelledby="notification-list-title">
        <h2 className="mb-3 text-lg font-semibold" id="notification-list-title">รายการล่าสุด</h2>
        {items.length ? (
          <div className="overflow-hidden rounded-lg border bg-card">
            {items.map((item) => (
              <article className={`flex flex-col gap-3 border-b p-4 last:border-b-0 sm:flex-row sm:items-start sm:justify-between ${item.read_at ? "" : "bg-brand-soft/40"}`} key={item.id}>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {!item.read_at ? <span className="h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="ยังไม่ได้อ่าน" /> : null}
                    <h3 className="font-semibold">{item.title}</h3>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{item.body}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{formatThaiDateTime(item.created_at)}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {!item.read_at ? (
                    <form action={markNotificationRead}>
                      <input name="notificationId" type="hidden" value={item.id} />
                      <Button size="sm" type="submit" variant="outline"><Check className="h-4 w-4" />อ่านแล้ว</Button>
                    </form>
                  ) : null}
                  <form action={openNotification}>
                    <input name="notificationId" type="hidden" value={item.id} />
                    <Button size="sm" type="submit">เปิดรายการ</Button>
                  </form>
                </div>
              </article>
            ))}
            <nav aria-label="หน้าการแจ้งเตือน" className="flex items-center justify-between border-t bg-muted/25 px-4 py-3 text-sm">
              {page > 1 ? <a className="font-medium text-brand-foreground underline" href={pageHref(page - 1)}>← ใหม่กว่า</a> : <span className="text-muted-foreground">หน้าแรก</span>}
              <span className="text-muted-foreground">หน้า {page}</span>
              {hasMore ? <a className="font-medium text-brand-foreground underline" href={pageHref(page + 1)}>เก่ากว่า →</a> : <span className="text-muted-foreground">สิ้นสุดรายการ</span>}
            </nav>
          </div>
        ) : page > 1 ? <EmptyState icon={Bell} title="สิ้นสุดรายการ" description="ไม่มีการแจ้งเตือนเก่ากว่านี้" action={<a className="font-medium text-brand-foreground underline" href={pageHref(page - 1)}>← กลับหน้าก่อนหน้า</a>} /> : <EmptyState icon={Bell} title="ยังไม่มีการแจ้งเตือน" description="เมื่อมีงานที่ต้องติดตามหรือประกาศสำคัญ รายการจะปรากฏที่นี่" />}
      </section>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Settings2 className="h-5 w-5" />ตั้งค่าการแจ้งเตือน</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <PushNotificationControl />
          <form action={updateNotificationPreferences} className="space-y-3 border-t pt-5">
            <p className="text-sm text-muted-foreground">เลือกประเภทที่จะให้แจ้งเตือนผ่านมือถือ รายการในหน้านี้ยังอ่านย้อนหลังได้เสมอ</p>
            {accountType === "staff" ? (
              <>
                <label className="flex min-h-11 items-center gap-3"><input className="h-4 w-4 accent-brand" defaultChecked={preferences.reminders} name="reminders" type="checkbox" />เตือนลงเวลาและเช็กชื่อ</label>
                <label className="flex min-h-11 items-center gap-3"><input className="h-4 w-4 accent-brand" defaultChecked={preferences.summaries} name="summaries" type="checkbox" />สรุปสถานะช่วงเช้า (ผู้บริหาร/แอดมิน)</label>
              </>
            ) : null}
            <label className="flex min-h-11 items-center gap-3"><input className="h-4 w-4 accent-brand" defaultChecked={preferences.announcements} name="announcements" type="checkbox" />ประกาศสำคัญ</label>
            <Button type="submit" variant="outline">บันทึกประเภทแจ้งเตือน</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
