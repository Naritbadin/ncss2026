import { AlertCircle, BriefcaseBusiness, CalendarDays, CheckCircle2, CircleDashed, Clock3, HelpCircle } from "lucide-react";

import { statusPresentation, type StatusIcon, type StatusTone } from "@/lib/status-presentation";
import { cn } from "@/lib/utils";

const toneStyles: Record<StatusTone, string> = {
  danger: "bg-rose-100 text-rose-800 ring-rose-200",
  info: "bg-cyan-100 text-cyan-900 ring-cyan-200",
  leave: "bg-sky-100 text-sky-900 ring-sky-200",
  muted: "bg-slate-100 text-slate-700 ring-slate-300",
  official: "bg-violet-100 text-violet-900 ring-violet-200",
  review: "bg-orange-100 text-orange-900 ring-orange-200",
  success: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  warning: "bg-amber-100 text-amber-900 ring-amber-200",
};

function Icon({ icon }: { icon: StatusIcon }) {
  if (icon === "alert") return <AlertCircle className="h-3.5 w-3.5" />;
  if (icon === "briefcase") return <BriefcaseBusiness className="h-3.5 w-3.5" />;
  if (icon === "calendar") return <CalendarDays className="h-3.5 w-3.5" />;
  if (icon === "clock") return <Clock3 className="h-3.5 w-3.5" />;
  if (icon === "pending") return <CircleDashed className="h-3.5 w-3.5" />;
  if (icon === "success") return <CheckCircle2 className="h-3.5 w-3.5" />;
  return <HelpCircle className="h-3.5 w-3.5" />;
}

export function StatusBadge({ className, status }: { className?: string; status: string | null | undefined }) {
  const label = status || "ยังไม่ยืนยัน";
  const presentation = statusPresentation(label);
  return (
    <span
      className={cn(
        "inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
        toneStyles[presentation.tone],
        className,
      )}
    >
      <Icon icon={presentation.icon} />
      {label}
    </span>
  );
}
