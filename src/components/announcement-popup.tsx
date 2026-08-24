"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BellRing, CalendarDays, X } from "lucide-react";

import { dismissAnnouncementsForToday } from "@/actions/announcements";
import { announcementKindLabel, announcementKindStyles } from "@/components/announcement-presentation";
import { Button } from "@/components/ui/button";
import type { AnnouncementItem } from "@/lib/announcement-data";
import { cn } from "@/lib/utils";

export function AnnouncementPopup({ announcements, calendarHref }: { announcements: AnnouncementItem[]; calendarHref: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [open, setOpen] = useState(announcements.length > 0);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
  }, [open]);

  function dismiss(destination?: string) {
    setError("");
    startTransition(async () => {
      try {
        await dismissAnnouncementsForToday(announcements.map((announcement) => announcement.id));
        dialogRef.current?.close();
        setOpen(false);
        if (destination) router.push(destination);
      } catch {
        setError("ยังปิดประกาศไม่ได้ กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง");
      }
    });
  }

  if (!announcements.length) return null;

  return (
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
                <p className="mt-0.5 text-sm text-muted-foreground">ประกาศที่ควรทราบวันนี้ {announcements.length} รายการ</p>
              </div>
            </div>
            <Button aria-label="ปิดประกาศวันนี้" disabled={pending} onClick={() => dismiss()} size="icon" type="button" variant="outline">
              <X className="h-5 w-5" aria-hidden="true" />
            </Button>
          </header>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-5 sm:px-6">
            {announcements.map((announcement) => (
              <article className="rounded-lg border bg-card p-4" key={announcement.id}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset", announcementKindStyles[announcement.kind])}>
                    {announcementKindLabel[announcement.kind]}
                  </span>
                  <p className="text-xs text-muted-foreground">โดย {announcement.creatorName}</p>
                </div>
                <h3 className="mt-3 font-semibold">{announcement.title}</h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">{announcement.body}</p>
              </article>
            ))}
            {error ? <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{error}</p> : null}
          </div>

          <footer className="flex flex-col-reverse gap-2 border-t bg-surface px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <Button disabled={pending} onClick={() => dismiss(calendarHref)} type="button" variant="outline">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              อ่านในหน้าปฏิทิน
            </Button>
            <Button disabled={pending} onClick={() => dismiss()} type="button">
              {pending ? "กำลังปิด" : "ปิดประกาศวันนี้"}
            </Button>
          </footer>
        </div>
      ) : null}
    </dialog>
  );
}
