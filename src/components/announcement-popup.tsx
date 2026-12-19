"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BellRing, CalendarDays, Clock3, MapPin, X } from "lucide-react";

import { dismissDailyPopupForToday } from "@/actions/daily-popup";
import { AnnouncementBody } from "@/components/announcement-body";
import { announcementKindLabel, announcementKindStyles } from "@/components/announcement-presentation";
import { Button } from "@/components/ui/button";
import type { AnnouncementItem } from "@/lib/announcement-data";
import type { PopupCalendarEvent } from "@/lib/daily-popup-data";
import { cn } from "@/lib/utils";

const calendarEventTypeLabels: Record<PopupCalendarEvent["eventType"], string> = {
  activity: "กิจกรรม",
  meeting: "ประชุม",
  other: "อื่น ๆ",
  work: "งาน",
};

function calendarEventTime(event: PopupCalendarEvent) {
  if (event.totalDays > 1) {
    if (event.dayNumber === 1 && event.startTime) return `เริ่ม ${event.startTime} น.`;
    if (event.dayNumber === event.totalDays && event.endTime) return `สิ้นสุด ${event.endTime} น.`;
    return null;
  }
  if (event.startTime && event.endTime) return `${event.startTime}–${event.endTime} น.`;
  if (event.startTime) return `เริ่ม ${event.startTime} น.`;
  if (event.endTime) return `สิ้นสุด ${event.endTime} น.`;
  return null;
}

function calendarEventProgress(event: PopupCalendarEvent) {
  if (event.totalDays <= 1) return null;
  if (event.dayNumber === 1) return "วันแรก";
  if (event.dayNumber === event.totalDays) return "วันสุดท้าย";
  return "กิจกรรมต่อเนื่อง";
}

export function AnnouncementPopup({
  announcements,
  calendarEvents,
  calendarHref,
  notificationHref,
  dismissalKey,
}: {
  announcements: AnnouncementItem[];
  calendarEvents: PopupCalendarEvent[];
  calendarHref: string;
  notificationHref: string;
  dismissalKey: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [pending, startTransition] = useTransition();
  const contentKey = [
    ...announcements.map((announcement) => `announcement:${announcement.id}`),
    ...calendarEvents.map((event) => `calendar:${event.id}`),
  ].sort().join(",");
  const storageKey = `ncss-daily-popup:${dismissalKey}:${contentKey}`;

  useEffect(() => {
    try {
      if (sessionStorage.getItem(storageKey)) return;
    } catch { /* The database remains the source of truth when storage is unavailable. */ }
    setOpen(true);
  }, [storageKey]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
  }, [open]);

  function dismiss(destination?: string) {
    setSyncError("");
    // Close optimistically so a slow or unavailable database cannot trap the user
    // inside a daily notice. The dismissal is still persisted in the background.
    dialogRef.current?.close();
    setOpen(false);
    try { sessionStorage.setItem(storageKey, "dismissed"); } catch { /* Continue with database persistence. */ }
    if (destination) router.push(destination);
    startTransition(async () => {
      try {
        await dismissDailyPopupForToday(
          announcements.map((announcement) => announcement.id),
          calendarEvents.map((event) => event.id),
        );
      } catch {
        setSyncError("ปิดประกาศในเครื่องนี้แล้ว แต่ยังบันทึกกับระบบไม่สำเร็จ ระบบอาจแสดงอีกครั้งเมื่อเข้าใช้งานครั้งถัดไป");
      }
    });
  }

  if (!announcements.length && !calendarEvents.length) return null;

  return (
    <>
    <dialog
      aria-labelledby="daily-announcements-title"
      className="fixed inset-0 m-auto max-h-[min(46rem,calc(100dvh-2rem))] w-[min(42rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-xl border-0 bg-surface p-0 text-card-foreground shadow-xl backdrop:bg-black/45"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) dismiss();
      }}
      onClose={() => setOpen(false)}
      ref={dialogRef}
    >
      {open ? (
        <div className="flex max-h-[min(46rem,calc(100dvh-2rem))] min-h-0 flex-col">
          <header className="flex items-start justify-between gap-4 border-b bg-brand-soft/60 px-5 py-4 sm:px-6">
            <div className="flex min-w-0 gap-3">
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-card text-brand shadow-sm ring-1 ring-brand-border">
                <BellRing className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-lg font-semibold" id="daily-announcements-title">ข่าวสารและประกาศ</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {announcements.length ? `ประกาศ ${announcements.length} รายการ` : ""}
                  {announcements.length && calendarEvents.length ? " · " : ""}
                  {calendarEvents.length ? `กิจกรรมวันนี้ ${calendarEvents.length} รายการ` : ""}
                </p>
              </div>
            </div>
            <Button aria-label="ปิดหน้าต่างสำหรับวันนี้" onClick={() => dismiss()} size="icon" type="button" variant="outline">
              <X className="h-5 w-5" aria-hidden="true" />
            </Button>
          </header>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
            {announcements.length ? (
              <section aria-labelledby="popup-announcements-title" className="space-y-2">
                {calendarEvents.length
                  ? <h3 className="flex items-center gap-2 text-sm font-semibold" id="popup-announcements-title"><BellRing className="h-4 w-4 text-brand" aria-hidden="true" />ประกาศ</h3>
                  : <h3 className="sr-only" id="popup-announcements-title">ประกาศ</h3>}
                <div className="divide-y overflow-hidden rounded-lg border bg-card">
                {announcements.map((announcement) => (
                  <article className={cn("p-4", announcement.kind === "urgent" && "bg-rose-50/50")} key={announcement.id}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset", announcementKindStyles[announcement.kind])}>
                        {announcementKindLabel[announcement.kind]}
                      </span>
                      <p className="text-xs text-muted-foreground">โดย {announcement.creatorName}</p>
                    </div>
                    <h4 className="mt-3 break-words font-semibold">{announcement.title}</h4>
                    <AnnouncementBody alwaysShow={announcement.kind === "urgent"} body={announcement.body} />
                  </article>
                ))}
                </div>
              </section>
            ) : null}
            {calendarEvents.length ? (
              <section aria-labelledby="today-calendar-events-title" className="space-y-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold" id="today-calendar-events-title">
                  <CalendarDays className="h-4 w-4 text-brand" aria-hidden="true" />
                  กิจกรรมวันนี้
                </h3>
                <div className="divide-y overflow-hidden rounded-lg border bg-card">
                {calendarEvents.map((event) => (
                  <article className="min-w-0 p-4" key={event.id}>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="font-medium text-brand-foreground">{calendarEventTypeLabels[event.eventType]}</span>
                      {calendarEventProgress(event) ? <span className="rounded-full bg-brand-soft px-2 py-0.5 font-medium text-brand-foreground">{calendarEventProgress(event)}</span> : null}
                      {calendarEventTime(event) ? <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" aria-hidden="true" />{calendarEventTime(event)}</span> : null}
                      {event.location ? <span className="inline-flex min-w-0 items-center gap-1"><MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="break-words">{event.location}</span></span> : null}
                    </div>
                    <h4 className="mt-2 break-words font-semibold">{event.title}</h4>
                    {event.description ? <AnnouncementBody body={event.description} /> : null}
                  </article>
                ))}
                </div>
              </section>
            ) : null}
          </div>

          <footer className="flex flex-col-reverse gap-2 border-t bg-surface px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            {announcements.length ? <Button onClick={() => dismiss(notificationHref)} type="button" variant="outline"><BellRing className="h-4 w-4" aria-hidden="true" />ดูประกาศ</Button> : null}
            {calendarEvents.length ? <Button onClick={() => dismiss(calendarHref)} type="button" variant="outline"><CalendarDays className="h-4 w-4" aria-hidden="true" />ดูปฏิทิน</Button> : null}
            <Button onClick={() => dismiss()} type="button">
              {pending ? "กำลังปิด" : "ปิดสำหรับวันนี้"}
            </Button>
          </footer>
        </div>
      ) : null}
    </dialog>
    {syncError ? <p aria-live="polite" className="fixed bottom-4 left-1/2 z-50 w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-0 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-lg">{syncError}</p> : null}
    </>
  );
}
