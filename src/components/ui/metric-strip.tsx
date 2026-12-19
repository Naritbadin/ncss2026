import type { LucideIcon } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

export type MetricStripItem = {
  active?: boolean;
  detail?: React.ReactNode;
  href?: string;
  icon?: LucideIcon;
  label: React.ReactNode;
  tone?: "danger" | "info" | "neutral" | "success" | "warning";
  unit?: React.ReactNode;
  value: React.ReactNode;
};

const toneStyles = {
  danger: "bg-rose-100 text-rose-700",
  info: "bg-sky-100 text-sky-700",
  neutral: "bg-slate-100 text-slate-700",
  success: "bg-emerald-100 text-emerald-700",
  warning: "bg-amber-100 text-amber-700",
};

export function MetricStrip({
  className,
  items,
}: {
  className?: string;
  items: MetricStripItem[];
}) {
  return (
    <section
      aria-label="ข้อมูลสรุป"
      className={cn(
        "grid gap-3 sm:grid-cols-2 lg:grid-cols-4",
        className,
      )}
    >
      {items.map((item, index) => {
        const Icon = item.icon;
        const toneClass = toneStyles[item.tone ?? "neutral"];
        const content = (
          <>
            {Icon ? (
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${toneClass}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
            ) : <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${toneClass}`} />}
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">{item.label}</p>
              <p className="mt-1 text-2xl font-semibold tracking-[-0.02em] tabular-nums">
                {item.value}
                {item.unit ? <span className="ml-1 text-sm font-medium text-muted-foreground">{item.unit}</span> : null}
              </p>
              {item.detail ? <div className="mt-1 text-xs text-muted-foreground">{item.detail}</div> : null}
            </div>
          </>
        );
        const itemClassName = cn(
          "panel-surface flex min-w-0 items-start gap-3 rounded-xl p-4 sm:p-5",
          item.href && "interactive-lift hover:bg-surface-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40",
          item.active && "ring-2 ring-brand/25",
        );

        return item.href ? (
          <Link
            aria-current={item.active ? "true" : undefined}
            className={itemClassName}
            href={item.href}
            key={`${String(item.label)}-${index}`}
          >
            {content}
          </Link>
        ) : (
          <div className={itemClassName} key={`${String(item.label)}-${index}`}>
            {content}
          </div>
        );
      })}
    </section>
  );
}
