import { AlertCircle, CheckCircle2, Clock3, HelpCircle } from "lucide-react";

import { cn } from "@/lib/utils";

const statusStyles: Record<string, string> = {
  "ขาด": "bg-red-50 text-red-700 ring-red-100",
  "ยังไม่ยืนยัน": "bg-slate-100 text-slate-700 ring-slate-200",
  "ยังไม่ลงเวลา": "bg-slate-100 text-slate-700 ring-slate-200",
  "รอตรวจสอบ": "bg-amber-50 text-amber-700 ring-amber-100",
  "ลา": "bg-sky-50 text-sky-700 ring-sky-100",
  "ลากิจ": "bg-sky-50 text-sky-700 ring-sky-100",
  "ลาป่วย": "bg-sky-50 text-sky-700 ring-sky-100",
  "สาย": "bg-amber-50 text-amber-700 ring-amber-100",
  "ตรวจสอบแล้ว": "bg-emerald-50 text-emerald-700 ring-emerald-100",
  "กำลังศึกษา": "bg-emerald-50 text-emerald-700 ring-emerald-100",
  "ปฏิบัติงาน": "bg-emerald-50 text-emerald-700 ring-emerald-100",
  "มาเรียน": "bg-emerald-50 text-emerald-700 ring-emerald-100",
  "มาปฏิบัติงาน": "bg-emerald-50 text-emerald-700 ring-emerald-100",
  "พักการเรียน": "bg-amber-50 text-amber-700 ring-amber-100",
  "ย้ายออก": "bg-slate-100 text-slate-700 ring-slate-200",
  "ย้ายสถานศึกษา": "bg-slate-100 text-slate-700 ring-slate-200",
  "ลาออก": "bg-slate-100 text-slate-700 ring-slate-200",
  "จบการศึกษา": "bg-sky-50 text-sky-700 ring-sky-100",
  "สำเร็จการศึกษา": "bg-sky-50 text-sky-700 ring-sky-100",
  "เกษียณ": "bg-slate-100 text-slate-700 ring-slate-200",
  "สิ้นสุดสัญญา": "bg-slate-100 text-slate-700 ring-slate-200",
};

function Icon({ status }: { status: string }) {
  if (["มาเรียน", "มาปฏิบัติงาน", "ปฏิบัติงาน", "ตรวจสอบแล้ว", "กำลังศึกษา"].includes(status)) return <CheckCircle2 className="h-3.5 w-3.5" />;
  if (["สาย", "รอตรวจสอบ", "พักการเรียน"].includes(status)) return <Clock3 className="h-3.5 w-3.5" />;
  if (["ขาด", "ย้ายออก", "ย้ายสถานศึกษา", "ลาออก", "เกษียณ", "สิ้นสุดสัญญา"].includes(status)) return <AlertCircle className="h-3.5 w-3.5" />;
  return <HelpCircle className="h-3.5 w-3.5" />;
}

export function StatusBadge({ className, status }: { className?: string; status: string | null | undefined }) {
  const label = status || "ยังไม่ยืนยัน";
  return (
    <span
      className={cn(
        "inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
        statusStyles[label] ?? "bg-muted text-muted-foreground ring-border",
        className,
      )}
    >
      <Icon status={label} />
      {label}
    </span>
  );
}
