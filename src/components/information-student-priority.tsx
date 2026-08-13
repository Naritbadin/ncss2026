import { AlertTriangle, CheckCircle2 } from "lucide-react";
import Link from "next/link";

import type { InformationStudentFocus } from "@/lib/information-dashboard";
import { cn } from "@/lib/utils";

type FocusCounts = Record<InformationStudentFocus, number>;

type Props = {
  academicYearId: number;
  counts: FocusCounts;
  focus: InformationStudentFocus;
};

const focusOrder: InformationStudentFocus[] = ["attention", "all", "today", "attendance", "profile"];
const focusLabels: Record<InformationStudentFocus, string> = {
  all: "ทุกคน",
  attendance: "มีประวัติขาด / สาย",
  attention: "ควรติดตาม",
  profile: "ข้อมูลไม่ครบ",
  today: "ขาด / สายวันนี้",
};

export function InformationStudentPriority({ academicYearId, counts, focus }: Props) {
  const attentionCount = counts.attention;
  return (
    <section className="space-y-4" aria-labelledby="student-priority-title">
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg",
            attentionCount ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800",
          )}>
            {attentionCount ? <AlertTriangle aria-hidden="true" className="h-5 w-5" /> : <CheckCircle2 aria-hidden="true" className="h-5 w-5" />}
          </span>
          <div>
            <h2 className="text-xl font-semibold" id="student-priority-title">
              {attentionCount ? `นักเรียนที่ควรติดตาม ${attentionCount.toLocaleString("th-TH")} คน` : "นักเรียนในห้องไม่มีรายการผิดปกติ"}
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
              เริ่มจากผู้ที่ขาดหรือสายวันนี้ แล้วจึงดูประวัติขาด–สายสะสมและข้อมูลวันเกิดหรือเพศที่ยังไม่ครบ
            </p>
          </div>
        </div>
        <p className="shrink-0 text-sm text-muted-foreground">
          แสดง <span className="font-semibold text-foreground">{counts[focus].toLocaleString("th-TH")}</span> จาก {counts.all.toLocaleString("th-TH")} คน
        </p>
      </div>

      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="กรองนักเรียนที่ควรติดตาม">
        {focusOrder.map((item) => (
          <Link
            aria-current={focus === item ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              focus === item && "border-brand bg-brand-soft text-brand-foreground",
            )}
            href={`?academicYearId=${academicYearId}&studentFocus=${item}#student-list`}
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
