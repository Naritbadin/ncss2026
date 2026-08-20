import { AlertCircle, CheckCircle2, Clock3, HelpCircle } from "lucide-react";

import { cn } from "@/lib/utils";

const statusStyles: Record<string, string> = {
  "ขาด": "bg-rose-100 text-rose-800 ring-rose-200",
  "ขออนุญาตเข้าสาย": "bg-sky-100 text-sky-800 ring-sky-200",
  "มีปัญหา": "bg-rose-100 text-rose-800 ring-rose-200",
  "ยังไม่ยืนยัน": "bg-slate-100 text-slate-700 ring-slate-300",
  "ยังไม่ลงเวลา": "bg-slate-100 text-slate-700 ring-slate-300",
  "รอตรวจสอบ": "bg-amber-100 text-amber-800 ring-amber-200",
  "เสี่ยง": "bg-amber-100 text-amber-800 ring-amber-200",
  "ควรปรับปรุง": "bg-amber-100 text-amber-800 ring-amber-200",
  "ลา": "bg-sky-100 text-sky-800 ring-sky-200",
  "ลากิจ": "bg-sky-100 text-sky-800 ring-sky-200",
  "ลาป่วย": "bg-sky-100 text-sky-800 ring-sky-200",
  "ลาคลอด": "bg-sky-100 text-sky-800 ring-sky-200",
  "ลาอุปสมบท": "bg-sky-100 text-sky-800 ring-sky-200",
  "ไม่ทราบสาเหตุ": "bg-slate-100 text-slate-700 ring-slate-300",
  "สาย": "bg-amber-100 text-amber-800 ring-amber-200",
  "ยืนยันแล้ว": "bg-emerald-100 text-emerald-800 ring-emerald-200",
  "ปกติ": "bg-emerald-100 text-emerald-800 ring-emerald-200",
  "จุดแข็ง": "bg-emerald-100 text-emerald-800 ring-emerald-200",
  "ตรวจสอบแล้ว": "bg-emerald-100 text-emerald-800 ring-emerald-200",
  "กำลังศึกษา": "bg-emerald-100 text-emerald-800 ring-emerald-200",
  "ปฏิบัติงาน": "bg-emerald-100 text-emerald-800 ring-emerald-200",
  "มาเรียน": "bg-emerald-100 text-emerald-800 ring-emerald-200",
  "มาปฏิบัติงาน": "bg-emerald-100 text-emerald-800 ring-emerald-200",
  "พักการเรียน": "bg-amber-100 text-amber-800 ring-amber-200",
  "ย้ายออก": "bg-slate-100 text-slate-700 ring-slate-300",
  "ย้ายสถานศึกษา": "bg-slate-100 text-slate-700 ring-slate-300",
  "ลาออก": "bg-slate-100 text-slate-700 ring-slate-300",
  "จบการศึกษา": "bg-sky-100 text-sky-800 ring-sky-200",
  "สำเร็จการศึกษา": "bg-sky-100 text-sky-800 ring-sky-200",
  "เกษียณ": "bg-slate-100 text-slate-700 ring-slate-300",
  "สิ้นสุดสัญญา": "bg-slate-100 text-slate-700 ring-slate-300",
  "ยังไม่ส่ง": "bg-slate-100 text-slate-700 ring-slate-300",
};

function Icon({ status }: { status: string }) {
  if (["ยืนยันแล้ว", "มาเรียน", "มาปฏิบัติงาน", "ปฏิบัติงาน", "ตรวจสอบแล้ว", "กำลังศึกษา", "ปกติ", "จุดแข็ง"].includes(status)) return <CheckCircle2 className="h-3.5 w-3.5" />;
  if (["ขออนุญาตเข้าสาย", "สาย", "รอตรวจสอบ", "พักการเรียน", "เสี่ยง", "ควรปรับปรุง", "ยังไม่ส่ง"].includes(status)) return <Clock3 className="h-3.5 w-3.5" />;
  if (["ขาด", "ไม่ทราบสาเหตุ", "ย้ายออก", "ย้ายสถานศึกษา", "ลาออก", "เกษียณ", "สิ้นสุดสัญญา", "มีปัญหา"].includes(status)) return <AlertCircle className="h-3.5 w-3.5" />;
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
