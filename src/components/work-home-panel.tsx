import Link from "next/link";
import { BriefcaseBusiness, CalendarDays, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { WorkItemRow } from "@/lib/work-management-data";
import { workStatusLabel } from "@/lib/work-directory";

export function WorkHomePanel({ items }: { items: WorkItemRow[] }) {
  const visible = items.slice(0, 5);
  return (
    <section className="overflow-hidden rounded-xl border bg-card" aria-labelledby="home-work-title">
      <header className="flex items-start justify-between gap-4 border-b bg-surface-strong px-4 py-4 sm:px-5">
        <div><h2 className="flex items-center gap-2 font-semibold" id="home-work-title"><BriefcaseBusiness className="h-5 w-5 text-brand" />งานที่กำลังติดตาม</h2><p className="mt-1 text-sm text-muted-foreground">งานโรงเรียนที่ยังแสดงอยู่และได้รับมอบหมาย</p></div>
        <Button asChild size="sm" variant="outline"><Link href="/work">ดูงานทั้งหมด</Link></Button>
      </header>
      {visible.length ? <div className="divide-y">{visible.map((item) => <Link className="group flex min-h-16 items-center justify-between gap-4 px-4 py-3 hover:bg-table-row-hover sm:px-5" href={`/work/${item.id}`} key={item.id}><div className="min-w-0"><p className="truncate font-medium">{item.title}</p><p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span>{item.start_date ?? "ไม่กำหนดวัน"}</span><span aria-hidden="true">·</span><span className="min-w-0 break-words">{item.group_name}</span><span aria-hidden="true">·</span><span>{workStatusLabel(item.status)}</span></p></div><ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></Link>)}</div> : <div className="px-5 py-7 text-center text-sm text-muted-foreground">ขณะนี้ไม่มีงานที่ต้องติดตาม</div>}
    </section>
  );
}
