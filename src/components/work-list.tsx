import Link from "next/link";
import { CalendarDays, ChevronRight, EyeOff, UsersRound } from "lucide-react";

import { EmptyState } from "@/components/ui/empty-state";
import type { WorkItemRow } from "@/lib/work-management-data";
import { workStatusLabel } from "@/lib/work-directory";

function thaiDate(value: string | null) {
  if (!value) return "ไม่กำหนดวัน";
  return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }).format(new Date(`${value}T00:00:00+07:00`));
}

function schedule(item: WorkItemRow) {
  if (!item.start_date) return "ไม่กำหนดวัน";
  const date = item.end_date && item.end_date !== item.start_date
    ? `${thaiDate(item.start_date)} – ${thaiDate(item.end_date)}`
    : thaiDate(item.start_date);
  const time = item.start_time || item.end_time
    ? ` · ${item.start_time ?? "—"}${item.end_time ? `–${item.end_time}` : ""} น.`
    : "";
  return `${date}${time}`;
}

export function WorkList({ archive = false, items }: { archive?: boolean; items: WorkItemRow[] }) {
  if (!items.length) return <EmptyState description={archive ? "ลองเปลี่ยนคำค้นหาหรือตัวกรอง" : "เมื่อมีการมอบหมาย งานจะแสดงที่นี่"} title={archive ? "ไม่พบงานในคลัง" : "ยังไม่มีงานที่ตรงกับตัวกรอง"} />;
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="divide-y">
        {items.map((item) => {
          const names = (item.assignee_names ?? "").split("||").filter(Boolean);
          return (
            <Link className="group grid min-h-24 gap-3 px-4 py-4 transition-colors hover:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[minmax(0,1fr)_auto] sm:px-5" href={`/work/${item.id}`} key={item.id}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={item.status === "completed" ? "rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800" : "rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900"}>{workStatusLabel(item.status)}</span>
                  <span className="text-xs font-medium text-brand">{item.group_name}</span>
                  {Boolean(item.is_hidden) ? <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><EyeOff className="h-3.5 w-3.5" />ซ่อนอยู่</span> : null}
                </div>
                <h2 className="mt-2 text-base font-semibold leading-6 text-foreground group-hover:text-brand-foreground">{item.title}</h2>
                <div className="mt-2 flex flex-col gap-1 text-sm text-muted-foreground sm:flex-row sm:flex-wrap sm:gap-x-5">
                  <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 shrink-0" />{schedule(item)}</span>
                  <span className="inline-flex items-center gap-1.5"><UsersRound className="h-4 w-4 shrink-0" />{names.length ? names.join(", ") : "ยังไม่มีผู้รับผิดชอบ"}</span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                {item.receipt_number ? <span className="text-xs text-muted-foreground">เลขรับ {String(item.receipt_number).padStart(3, "0")}/{item.receipt_year_buddhist}</span> : <span />}
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
