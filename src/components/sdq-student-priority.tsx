import { AlertTriangle, CheckCircle2 } from "lucide-react";
import Link from "next/link";

import type { SdqClassroomFocus, SdqStudentFocus, SdqTableView } from "@/lib/sdq-report-utils";
import { cn } from "@/lib/utils";

type Props = {
  classroomId: number;
  counts: Record<SdqStudentFocus, number>;
  focus: SdqStudentFocus;
  overviewFocus: SdqClassroomFocus;
  overviewQuery: string;
  overviewView: SdqTableView;
  query: string;
  tableView: SdqTableView;
  visibleCount: number;
};

const focusOrder: SdqStudentFocus[] = ["attention", "risk", "incomplete", "all"];
const focusLabels: Record<SdqStudentFocus, string> = {
  all: "นักเรียนทุกคน",
  attention: "ควรติดตาม",
  incomplete: "ประเมินไม่ครบ",
  risk: "เสี่ยง / มีปัญหา",
};

export function SdqStudentPriority({ classroomId, counts, focus, overviewFocus, overviewQuery, overviewView, query, tableView, visibleCount }: Props) {
  const attentionCount = counts.attention;
  return (
    <section aria-labelledby="sdq-student-priority-title" className="space-y-4">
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
            <h2 className="text-xl font-semibold" id="sdq-student-priority-title">
              {attentionCount
                ? `นักเรียนที่ควรติดตาม ${attentionCount.toLocaleString("th-TH")} คน`
                : "นักเรียนในห้องไม่มีรายการ SDQ ที่ต้องติดตาม"}
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
              แสดงผล “มีปัญหา” ก่อน “เสี่ยง” และบอกผู้ประเมินที่ยังไม่ส่ง เพื่อช่วยเลือกนักเรียนที่ควรเปิดดูรายละเอียดก่อน
            </p>
          </div>
        </div>
        <p className="shrink-0 text-sm text-muted-foreground">
          แสดง <span className="font-semibold text-foreground">{visibleCount.toLocaleString("th-TH")}</span> จาก {counts.all.toLocaleString("th-TH")} คน
        </p>
      </div>

      <nav aria-label="กรองนักเรียนตามสถานะ SDQ" className="flex gap-2 overflow-x-auto pb-1">
        {focusOrder.map((item) => (
          <Link
            aria-current={focus === item ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              focus === item && "border-brand bg-brand-soft text-brand-foreground",
            )}
            href={`/reports/sdq/classrooms/${classroomId}?sdqFocus=${overviewFocus}&overviewView=${overviewView}${overviewQuery ? `&overviewQ=${encodeURIComponent(overviewQuery)}` : ""}&studentFocus=${item}&tableView=${tableView}${query ? `&q=${encodeURIComponent(query)}` : ""}#sdq-student-list`}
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
