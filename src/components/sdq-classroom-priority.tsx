import { AlertTriangle, CheckCircle2 } from "lucide-react";
import Link from "next/link";

import type { SdqClassroomFocus } from "@/lib/sdq-report-utils";
import { cn } from "@/lib/utils";

type Props = {
  counts: Record<SdqClassroomFocus, number>;
  focus: SdqClassroomFocus;
  query: string;
  tableView: string;
  visibleCount: number;
};

const focusOrder: SdqClassroomFocus[] = ["attention", "risk", "incomplete", "all"];
const focusLabels: Record<SdqClassroomFocus, string> = {
  all: "ทุกห้อง",
  attention: "ควรติดตาม",
  incomplete: "ประเมินไม่ครบ",
  risk: "เสี่ยง / มีปัญหา",
};

export function SdqClassroomPriority({ counts, focus, query, tableView, visibleCount }: Props) {
  const attentionCount = counts.attention;
  return (
    <section aria-labelledby="sdq-classroom-priority-title" className="space-y-4">
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg",
            attentionCount ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800",
          )}>
            {attentionCount
              ? <AlertTriangle aria-hidden="true" className="h-5 w-5" />
              : <CheckCircle2 aria-hidden="true" className="h-5 w-5" />}
          </span>
          <div>
            <h2 className="text-xl font-semibold" id="sdq-classroom-priority-title">
              {attentionCount
                ? `ห้องที่ควรติดตาม ${attentionCount.toLocaleString("th-TH")} ห้อง`
                : "การประเมิน SDQ ทุกห้องเรียบร้อย"}
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
              เรียงห้องที่พบนักเรียนมีปัญหาและกลุ่มเสี่ยงก่อน แล้วจึงแสดงห้องที่แบบประเมินจากนักเรียน ผู้ปกครอง หรือครูยังไม่ครบ
            </p>
          </div>
        </div>
        <p className="shrink-0 text-sm text-muted-foreground">
          แสดง <span className="font-semibold text-foreground">{visibleCount.toLocaleString("th-TH")}</span> จาก {counts.all.toLocaleString("th-TH")} ห้อง
        </p>
      </div>

      <nav aria-label="กรองห้องตามสถานะ SDQ" className="flex gap-2 overflow-x-auto pb-1">
        {focusOrder.map((item) => (
          <Link
            aria-current={focus === item ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              focus === item && "border-brand bg-brand-soft text-brand-foreground",
            )}
            href={`?sdqFocus=${item}&tableView=${tableView}${query ? `&q=${encodeURIComponent(query)}` : ""}#sdq-classroom-list`}
            key={item}
          >
            {focusLabels[item]}
            <span className="tabular-nums text-muted-foreground">{counts[item].toLocaleString("th-TH")}</span>
          </Link>
        ))}
      </nav>
    </section>
  );
}
