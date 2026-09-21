"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, Clock3, MapPin, X } from "lucide-react";
import Link from "next/link";

import { CalendarEventDrawer } from "@/components/calendar-event-drawer";
import { Button } from "@/components/ui/button";
import {
  calendarEventTotalDays,
  formatCalendarEventDateRange,
} from "@/lib/calendar-event";

export type CalendarGridEvent = {
  id: number;
  eventDate: string;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  title: string;
  description: string | null;
  location: string | null;
  eventType: string;
  creatorName: string;
  canEdit: boolean;
};

export type CalendarGridDay = {
  date: string;
  holiday: boolean;
  schoolDay: boolean;
  title: string | null;
};

type Props = {
  cells: Array<string | null>;
  days: CalendarGridDay[];
  events: CalendarGridEvent[];
};

const weekDays = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

function eventTime(event: CalendarGridEvent) {
  const start = event.startTime?.slice(0, 5);
  const end = event.endTime?.slice(0, 5);
  const multipleDays = calendarEventTotalDays(event.eventDate, event.endDate) > 1;
  if (multipleDays) {
    if (start && end) return `เริ่ม ${start} น. วันแรก · สิ้นสุด ${end} น. วันสุดท้าย`;
    if (start) return `เริ่ม ${start} น. ในวันแรก`;
    if (end) return `สิ้นสุด ${end} น. ในวันสุดท้าย`;
    return "ไม่ระบุเวลา";
  }
  if (start && end) return `${start} - ${end} น.`;
  if (start) return `เริ่ม ${start} น.`;
  if (end) return `สิ้นสุด ${end} น.`;
  return "ไม่ระบุเวลา";
}

function eventKind(event: CalendarGridEvent) {
  if (event.id < 0) return "งาน";
  if (event.eventType === "meeting") return "ประชุม";
  if (event.eventType === "work") return "งาน";
  if (event.eventType === "other") return "อื่น ๆ";
  return "กิจกรรม";
}

export function SchoolCalendarGrid({ cells, days, events }: Props) {
  const [selected, setSelected] = useState<CalendarGridEvent | null>(null);
  const [overflowDay, setOverflowDay] = useState<{ date: string; events: CalendarGridEvent[] } | null>(null);
  const selectedDialogRef = useRef<HTMLDialogElement>(null);
  const overflowDialogRef = useRef<HTMLDialogElement>(null);
  const returnFocusRef = useRef<HTMLButtonElement>(null);
  const dayMap = new Map(days.map((day) => [day.date, day]));
  const eventMap = new Map<string, CalendarGridEvent[]>();
  for (const event of events) {
    for (const date of cells) {
      if (!date || date < event.eventDate || date > (event.endDate ?? event.eventDate)) continue;
      eventMap.set(date, [...(eventMap.get(date) ?? []), event]);
    }
  }

  useEffect(() => {
    if (!selected && !overflowDay) {
      returnFocusRef.current?.focus();
      returnFocusRef.current = null;
    }
  }, [overflowDay, selected]);

  useEffect(() => {
    if (!selected && !overflowDay) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (selected) setSelected(null);
      else setOverflowDay(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [overflowDay, selected]);

  useEffect(() => {
    const dialog = overflowDialogRef.current;
    if (overflowDay && dialog && !dialog.open) dialog.showModal();
    if (!overflowDay && dialog?.open) dialog.close();
  }, [overflowDay]);

  useEffect(() => {
    const dialog = selectedDialogRef.current;
    if (selected && dialog && !dialog.open) dialog.showModal();
    if (!selected && dialog?.open) dialog.close();
  }, [selected]);

  return (
    <>
      <div className="rounded-md">
      <div className="grid grid-cols-7 border-l border-t">
        {weekDays.map((day) => (
          <div className="border-b border-r bg-muted px-1 py-2 text-center text-xs font-medium text-muted-foreground sm:px-2" key={day}>{day}</div>
        ))}
        {cells.map((date, index) => {
          if (!date) return <div className="min-h-20 border-b border-r bg-muted/30 sm:min-h-24" key={`blank-${index}`} />;
          const day = dayMap.get(date);
          const dayEvents = eventMap.get(date) ?? [];
          return (
            <div aria-label={`${formatCalendarEventDateRange(date, null)} · ${dayEvents.length} รายการ`} className={`min-h-20 border-b border-r p-1 sm:min-h-28 sm:p-2 ${day?.holiday ? "bg-red-50/45" : day?.schoolDay ? "bg-emerald-50/45" : "bg-white"}`} key={date} role="group">
              <div className="flex flex-col items-start justify-between gap-0.5 sm:flex-row sm:gap-1">
                <span className="text-xs font-medium sm:text-sm">{Number(date.slice(-2))}</span>
                {day?.holiday ? <span className="text-xs text-red-700">หยุด</span> : day?.schoolDay ? <span className="text-xs text-emerald-700">วันเรียน</span> : null}
              </div>
              {day?.title ? <p className="mt-1 hidden line-clamp-2 text-xs text-muted-foreground sm:block">{day.title}</p> : null}
              <div className="mt-1 space-y-1">
                {dayEvents.slice(0, 3).map((event) => (
                  <div key={event.id}>
                    <button
                      aria-label={`${eventKind(event)} ${event.title} · ${formatCalendarEventDateRange(event.eventDate, event.endDate)}`}
                      className="min-h-11 w-full cursor-pointer rounded bg-brand-soft px-0.5 py-0.5 text-left text-brand-foreground outline-none transition-colors hover:bg-brand-soft-hover focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 sm:px-1.5"
                      onClick={(clickEvent) => { returnFocusRef.current = clickEvent.currentTarget; setSelected(event); }}
                      title={event.title}
                      type="button"
                    >
                      <span className="line-clamp-3 text-[9px] leading-3 sm:line-clamp-2 sm:text-[11px] sm:leading-4">{event.title}</span>
                    </button>
                  </div>
                ))}
                {dayEvents.length > 3 ? <button aria-label={`ดูรายการทั้งหมด ${dayEvents.length} รายการ วันที่ ${formatCalendarEventDateRange(date, null)}`} className="min-h-11 text-xs font-medium text-brand underline" onClick={(clickEvent) => { returnFocusRef.current = clickEvent.currentTarget; setOverflowDay({ date, events: dayEvents }); }} type="button">ดูอีก {dayEvents.length - 3} รายการ</button> : null}
              </div>
            </div>
          );
        })}
      </div>
      </div>

      {overflowDay ? (
        <dialog
          aria-labelledby="calendar-overflow-title"
          className="fixed inset-0 z-50 m-auto flex max-h-[min(38rem,calc(100dvh-2rem))] w-[min(32rem,calc(100vw-2rem))] max-w-none flex-col overflow-hidden rounded-lg border bg-white p-0 shadow-xl backdrop:bg-black/30"
          onCancel={(event) => { event.preventDefault(); setOverflowDay(null); }}
          onClose={() => setOverflowDay(null)}
          ref={overflowDialogRef}
        >
            <div className="flex items-start justify-between gap-4 border-b px-5 py-4">
              <div>
                <h3 className="font-semibold" id="calendar-overflow-title">{formatCalendarEventDateRange(overflowDay.date, null)}</h3>
                <p className="mt-1 text-sm text-muted-foreground">กิจกรรมและงาน {overflowDay.events.length} รายการ</p>
              </div>
              <Button aria-label="ปิดรายการกิจกรรม" onClick={() => setOverflowDay(null)} size="icon" type="button" variant="ghost"><X className="h-5 w-5" /></Button>
            </div>
            <div className="min-h-0 flex-1 divide-y overflow-y-auto px-3 py-2">
              {overflowDay.events.map((event) => (
                <button
                  className="block min-h-11 w-full rounded-md px-3 py-3 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  key={event.id}
                  onClick={() => {
                    setOverflowDay(null);
                    setSelected(event);
                  }}
                  type="button"
                >
                  <span className="block font-medium">{event.title}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {eventKind(event)} · {formatCalendarEventDateRange(event.eventDate, event.endDate)}
                    {event.startTime || event.endTime ? ` · ${eventTime(event)}` : ""}
                  </span>
                </button>
              ))}
            </div>
        </dialog>
      ) : null}

      {selected ? (
        <dialog
          aria-labelledby="calendar-selected-title"
          className="fixed inset-0 z-50 m-auto max-h-[min(38rem,calc(100dvh-2rem))] w-[min(32rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-lg border bg-white p-0 shadow-xl backdrop:bg-black/30"
          onCancel={(event) => { event.preventDefault(); setSelected(null); }}
          onClose={() => setSelected(null)}
          ref={selectedDialogRef}
        >
          <div className="max-h-[min(38rem,calc(100dvh-2rem))] overflow-y-auto p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold" id="calendar-selected-title">{selected.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{eventKind(selected)}</p>
              </div>
              <Button aria-label="ปิด" onClick={() => setSelected(null)} size="icon" type="button" variant="ghost"><X className="h-5 w-5" /></Button>
            </div>
            <div className="mt-4 space-y-2 text-sm">
              <p className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />{formatCalendarEventDateRange(selected.eventDate, selected.endDate)}</p>
              {selected.startTime || selected.endTime ? <p className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-muted-foreground" />{eventTime(selected)}</p> : null}
              {selected.location ? <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-muted-foreground" />{selected.location}</p> : null}
              {selected.description ? <p className="rounded-md bg-muted p-3 leading-6">{selected.description}</p> : <p className="text-muted-foreground">ไม่มีรายละเอียดเพิ่มเติม</p>}
              <p className="text-xs text-muted-foreground">บันทึกโดย {selected.creatorName}</p>
            </div>
            {selected.canEdit ? (
              <div className="mt-5">
                <CalendarEventDrawer
                  defaultDate={selected.eventDate}
                  event={{
                    description: selected.description,
                    endDate: selected.endDate,
                    endTime: selected.endTime,
                    eventDate: selected.eventDate,
                    eventType: selected.eventType,
                    id: selected.id,
                    location: selected.location,
                    startTime: selected.startTime,
                    title: selected.title,
                  }}
                />
              </div>
            ) : null}
            {selected.id < 0 ? (
              <Button asChild className="mt-5 w-full" variant="outline">
                <Link href={`/work/${-selected.id}`}>เปิดรายละเอียดงาน</Link>
              </Button>
            ) : null}
          </div>
        </dialog>
      ) : null}
    </>
  );
}
