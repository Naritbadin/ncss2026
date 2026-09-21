import Link from "next/link";
import { CheckCircle2, UserRoundCheck, UsersRound } from "lucide-react";

import {
  type StaffDailyFocus,
  type StaffDailySignal,
  staffDailyTotals,
} from "@/lib/attendance-dashboard";
import { cn } from "@/lib/utils";

type Props = {
  date: string;
  focus: StaffDailyFocus;
  manageMode: boolean;
  rows: StaffDailySignal[];
};

const focusLabels: Record<StaffDailyFocus, string> = {
  absent: "ขาด / ไม่ทราบ",
  all: "ทั้งหมด",
  attention: "ต้องติดตาม",
  late: "สาย",
  leave: "ลา / ราชการ",
  missing: "ยังไม่ลงเวลา",
  recorded: "ลงเวลาแล้ว",
  unverified: "รอตรวจสอบ",
};
const focusOrder: StaffDailyFocus[] = ["all", "recorded", "attention", "missing", "late", "absent", "unverified", "leave"];

export function StaffDailyOverview({ date, focus, manageMode, rows }: Props) {
  const totals = staffDailyTotals(rows);
  const counts: Record<StaffDailyFocus, number> = {
    absent: totals.absent,
    all: totals.total,
    attention: totals.attention,
    late: totals.late,
    leave: totals.leave,
    missing: totals.missing,
    recorded: totals.recorded,
    unverified: totals.unverified,
  };
  const needsAttention = totals.attention > 0;

  return (
    <section className="space-y-4" aria-labelledby="staff-daily-overview-title">
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="grid lg:grid-cols-[minmax(18rem,0.82fr)_minmax(0,1.18fr)]">
          <div className={cn("p-5 sm:p-6", needsAttention ? "bg-rose-50 text-rose-950" : "bg-emerald-50 text-emerald-950")}>
            <div className="flex items-center gap-2 text-sm font-medium">
              {needsAttention ? <UsersRound className="h-5 w-5" aria-hidden="true" /> : <CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
              สถานะบุคลากรวันนี้
            </div>
            <h2 className="mt-3 text-2xl font-semibold" id="staff-daily-overview-title">
              {needsAttention ? `ต้องติดตาม ${totals.attention} คน` : "ข้อมูลวันนี้เรียบร้อย"}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 opacity-80">
              มีสถานะแล้ว {totals.recorded}/{totals.total} คน เริ่มจากผู้ที่ยังไม่ลงเวลา ขาด สาย หรือมีรายการรอตรวจสอบ
            </p>
          </div>
          <dl className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
            <StaffSignal label="ยังไม่ลงเวลา" tone={totals.missing > 0 ? "danger" : "neutral"} value={totals.missing} />
            <StaffSignal label="สาย" tone={totals.late > 0 ? "warning" : "neutral"} value={totals.late} />
            <StaffSignal label="ขาด / ไม่ทราบ" tone={totals.absent > 0 ? "danger" : "neutral"} value={totals.absent} />
            <StaffSignal label="รอตรวจสอบ" tone={totals.unverified > 0 ? "warning" : "neutral"} value={totals.unverified} />
          </dl>
        </div>
      </div>

      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="กรองสถานะบุคลากรประจำวัน">
        {focusOrder.map((item) => (
          <Link
            aria-current={focus === item ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              focus === item && "border-brand bg-brand-soft text-brand-foreground",
            )}
            href={`?view=daily&date=${date}&filter=${item}${manageMode ? "&mode=manage" : ""}#staff-list`}
            key={item}
          >
            {focusLabels[item]}
            <span className="tabular-nums text-muted-foreground">{counts[item]}</span>
          </Link>
        ))}
      </nav>
    </section>
  );
}

export function staffDailyFocusLabel(focus: StaffDailyFocus) {
  return focusLabels[focus];
}

function StaffSignal({ label, tone, value }: { label: string; tone: "danger" | "neutral" | "warning"; value: number }) {
  const valueClass = tone === "danger" ? "text-rose-800" : tone === "warning" ? "text-amber-800" : "text-foreground";
  return (
    <div className="bg-card p-4 sm:p-5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn("mt-1 flex items-center gap-2 text-2xl font-semibold tabular-nums", valueClass)}>
        {value.toLocaleString("th-TH")}
        <span className="text-sm font-medium text-muted-foreground">คน</span>
        {label === "รอตรวจสอบ" && value > 0 ? <UserRoundCheck className="h-5 w-5" aria-hidden="true" /> : null}
      </dd>
    </div>
  );
}
