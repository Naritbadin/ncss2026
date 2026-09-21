import { Archive, BellRing, CalendarClock, Trash2 } from "lucide-react";

import { archiveAnnouncement, deleteAnnouncement } from "@/actions/announcements";
import { AnnouncementBody } from "@/components/announcement-body";
import { AnnouncementDrawer } from "@/components/announcement-drawer";
import { announcementAudienceLabel, announcementKindLabel, announcementKindStyles, announcementStatusLabel, announcementStatusStyles } from "@/components/announcement-presentation";
import { InlineActionForm } from "@/components/inline-action-form";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import type { AnnouncementItem } from "@/lib/announcement-data";
import { formatThaiDate } from "@/lib/school-time";
import { cn } from "@/lib/utils";

function announcementTime(value: string) {
  return `${formatThaiDate(value.slice(0, 10))} เวลา ${value.slice(11, 16)} น.`;
}

export function AnnouncementFeed({
  announcements,
  canManage,
  defaultStartsAt,
  hasMore,
  month,
  page,
  query,
}: {
  announcements: AnnouncementItem[];
  canManage: boolean;
  defaultStartsAt: string;
  hasMore: boolean;
  month?: string;
  page: number;
  query: string;
}) {
  const pageHref = (nextPage: number, search = query) => {
    const params = new URLSearchParams();
    if (month) params.set("month", month);
    if (search) params.set("announcementQ", search);
    if (nextPage > 1) params.set("announcementPage", String(nextPage));
    return `?${params.toString()}#announcements`;
  };

  return (
    <section className="scroll-mt-24 space-y-4" id="announcements" aria-labelledby="announcements-title">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold" id="announcements-title"><BellRing className="h-5 w-5 text-brand" aria-hidden="true" />ข่าวสารและประกาศ</h2>
          <p className="mt-1 text-sm text-muted-foreground">ติดตามข่าวสำคัญและรายละเอียดการอัปเดตของโรงเรียน</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex min-w-0 flex-1 gap-2 sm:flex-none" method="get">
            {month ? <input name="month" type="hidden" value={month} /> : null}
            <input name="announcementQ" type="search" defaultValue={query} className="min-h-11 min-w-0 flex-1 rounded-md border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring/35 sm:w-56" placeholder="ค้นหาประกาศ" aria-label="ค้นหาประกาศ" />
            <button className="min-h-11 rounded-md border px-3 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" type="submit">ค้นหา</button>
          </form>
          {query ? <a className="text-sm text-muted-foreground underline" href={pageHref(1, "")}>ล้างค้นหา</a> : null}
          {canManage ? <AnnouncementDrawer defaultStartsAt={defaultStartsAt} /> : null}
        </div>
      </header>

      {announcements.length ? (
        <>
        <p className="text-sm text-muted-foreground" role="status">{query ? `ผลค้นหา “${query}” · ` : ""}แสดง {announcements.length} รายการในหน้านี้</p>
        <div className="divide-y overflow-hidden rounded-xl border bg-card">
          {announcements.map((announcement) => (
            <article className="p-4 sm:p-5" key={announcement.id}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset", announcementKindStyles[announcement.kind])}>{announcementKindLabel[announcement.kind]}</span>
                    <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">{announcementAudienceLabel[announcement.audience]}</span>
                    {canManage ? <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset", announcementStatusStyles[announcement.status])}>{announcementStatusLabel[announcement.status]}</span> : null}
                  </div>
                  <h3 className="mt-3 font-semibold">{announcement.title}</h3>
                  <AnnouncementBody alwaysShow={announcement.kind === "urgent"} body={announcement.body} />
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />เริ่ม {announcementTime(announcement.startsAt)}</span>
                    {announcement.endsAt ? <span>ถึง {announcementTime(announcement.endsAt)}</span> : <span>ไม่กำหนดวันสิ้นสุด</span>}
                    <span>โดย {announcement.creatorName}</span>
                  </div>
                </div>
                {canManage ? (
                  <div className="flex shrink-0 gap-2">
                    <AnnouncementDrawer announcement={announcement} defaultStartsAt={defaultStartsAt} iconOnly />
                    {announcement.status !== "archived" ? (
                      <InlineActionForm action={archiveAnnouncement} errorMessage="ไม่สามารถเก็บประกาศได้" successMessage="เก็บประกาศแล้ว">
                        <input name="announcementId" type="hidden" value={announcement.id} />
                        <ConfirmSubmitButton aria-label={`เก็บประกาศ ${announcement.title}`} confirmMessage="เก็บประกาศนี้และหยุดแสดงต่อผู้ใช้หรือไม่" pendingText="..." size="icon" variant="outline"><Archive className="h-4 w-4" aria-hidden="true" /></ConfirmSubmitButton>
                      </InlineActionForm>
                    ) : null}
                    <InlineActionForm action={deleteAnnouncement} errorMessage="ไม่สามารถลบประกาศได้ อาจถูกลบไปแล้ว" successMessage="ลบประกาศแล้ว">
                      <input name="announcementId" type="hidden" value={announcement.id} />
                      <ConfirmSubmitButton aria-label={`ลบประกาศ ${announcement.title}`} confirmMessage="ยืนยันลบประกาศถาวรใช่ไหม? การดำเนินการนี้กู้คืนไม่ได้" pendingText="..." size="icon" variant="destructive"><Trash2 className="h-4 w-4" aria-hidden="true" /></ConfirmSubmitButton>
                    </InlineActionForm>
                  </div>
                ) : null}
              </div>
            </article>
          ))}
        </div>
        <nav aria-label="หน้าประกาศ" className="flex items-center justify-between border-t bg-muted/25 px-4 py-3 text-sm">
          {page > 1 ? <a className="font-medium text-brand-foreground underline" href={pageHref(page - 1)}>← ใหม่กว่า</a> : <span className="text-muted-foreground">หน้าแรก</span>}
          <span className="text-muted-foreground">หน้า {page}</span>
          {hasMore ? <a className="font-medium text-brand-foreground underline" href={pageHref(page + 1)}>เก่ากว่า →</a> : <span className="text-muted-foreground">สิ้นสุดรายการ</span>}
        </nav>
        </>
      ) : (
        <div className="rounded-xl border border-dashed bg-card px-5 py-10 text-center">
          <BellRing className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 font-medium">{query ? "ไม่พบประกาศที่ค้นหา" : "ยังไม่มีประกาศในหน้านี้"}</p>
          {page > 1 ? <a className="mt-3 inline-block text-sm text-brand underline" href={pageHref(page - 1)}>กลับหน้าก่อนหน้า</a> : <p className="mt-1 text-sm text-muted-foreground">ประกาศใหม่ของโรงเรียนจะแสดงในส่วนนี้</p>}
        </div>
      )}
    </section>
  );
}
