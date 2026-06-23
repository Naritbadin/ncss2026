"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, Clock3, MapPin, Pencil, X } from "lucide-react";

import { Button } from "@/components/ui/button";

export type CalendarGridEvent = {
  id: number;
  eventDate: string;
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
  return start ? `${start}${end ? ` - ${end}` : ""} น.` : "ตลอดวัน";
}

export function SchoolCalendarGrid({ cells, days, events }: Props) {
  const [selected, setSelected] = useState<CalendarGridEvent | null>(null);
  const dayMap = new Map(days.map((day) => [day.date, day]));
  const eventMap = new Map<string, CalendarGridEvent[]>();
  for (const event of events) eventMap.set(event.eventDate, [...(eventMap.get(event.eventDate) ?? []), event]);

  useEffect(() => {
    if (!selected) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [selected]);

  return (
    <>
      <div className="overflow-x-auto rounded-md">
      <div className="grid min-w-[720px] grid-cols-7 border-l border-t md:min-w-0">
        {weekDays.map((day) => (
          <div className="border-b border-r bg-muted px-2 py-2 text-center text-xs font-medium text-muted-foreground" key={day}>{day}</div>
        ))}
        {cells.map((date, index) => {
          if (!date) return <div className="min-h-24 border-b border-r bg-muted/30" key={`blank-${index}`} />;
          const day = dayMap.get(date);
          const dayEvents = eventMap.get(date) ?? [];
          return (
            <div className={`min-h-28 border-b border-r p-2 ${day?.holiday ? "bg-red-50/45" : day?.schoolDay ? "bg-emerald-50/45" : "bg-white"}`} key={date}>
              <div className="flex items-start justify-between gap-1">
                <span className="text-sm font-medium">{Number(date.slice(-2))}</span>
                {day?.holiday ? <span className="text-[10px] text-red-700">หยุด</span> : day?.schoolDay ? <span className="text-[10px] text-emerald-700">วันเรียน</span> : null}
              </div>
              {day?.title ? <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{day.title}</p> : null}
              <div className="mt-1 space-y-1">
                {dayEvents.slice(0, 3).map((event) => (
                  <div className="group/event relative" key={event.id}>
                    <button
                      className="block min-h-9 w-full cursor-pointer truncate rounded bg-brand-soft px-2 py-1.5 text-left text-xs text-brand-foreground outline-none transition-colors hover:bg-brand-soft-hover focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => setSelected(event)}
                      type="button"
                    >
                      {event.startTime?.slice(0, 5)} {event.title}
                    </button>
                    <div className="pointer-events-none absolute bottom-full left-0 z-30 mb-2 hidden w-64 rounded-md border bg-white p-3 text-left shadow-lg group-hover/event:block group-focus-within/event:block">
                      <p className="text-sm font-semibold text-foreground">{event.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{eventTime(event)}</p>
                      {event.description ? <p className="mt-2 line-clamp-3 text-xs text-foreground">{event.description}</p> : null}
                    </div>
                  </div>
                ))}
                {dayEvents.length > 3 ? <button className="min-h-8 text-xs text-muted-foreground underline" onClick={() => setSelected(dayEvents[3])} type="button">อีก {dayEvents.length - 3} รายการ</button> : null}
              </div>
            </div>
          );
        })}
      </div>
      </div>

      {selected ? (
        <div aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" role="dialog">
          <button aria-label="ปิดรายละเอียดกิจกรรม" className="absolute inset-0 cursor-default" onClick={() => setSelected(null)} type="button" />
          <div className="relative z-10 w-full max-w-md rounded-lg border bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-brand">รายละเอียดกิจกรรม</p>
                <h3 className="mt-1 text-lg font-semibold">{selected.title}</h3>
              </div>
              <Button aria-label="ปิด" onClick={() => setSelected(null)} size="icon" type="button" variant="ghost"><X className="h-5 w-5" /></Button>
            </div>
            <div className="mt-4 space-y-2 text-sm">
              <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-muted-foreground" />{selected.eventDate}</p>
              <p className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-muted-foreground" />{eventTime(selected)}</p>
              {selected.location ? <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-muted-foreground" />{selected.location}</p> : null}
              {selected.description ? <p className="rounded-md bg-muted p-3 leading-6">{selected.description}</p> : <p className="text-muted-foreground">ไม่มีรายละเอียดเพิ่มเติม</p>}
              <p className="text-xs text-muted-foreground">บันทึกโดย {selected.creatorName}</p>
            </div>
            {selected.canEdit ? <Button asChild className="mt-5" variant="outline"><Link href={`/calendar/events/${selected.id}/edit`}><Pencil className="h-4 w-4" />แก้ไขกิจกรรม</Link></Button> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
