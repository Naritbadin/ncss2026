import type { LucideIcon } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

export type MetricStripItem = {
  active?: boolean;
  detail?: React.ReactNode;
  href?: string;
  icon?: LucideIcon;
  label: React.ReactNode;
  value: React.ReactNode;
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
        "grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-4",
        className,
      )}
    >
      {items.map((item, index) => {
        const Icon = item.icon;
        const content = (
          <>
            {Icon ? (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-foreground">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
            ) : null}
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">{item.label}</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums">{item.value}</p>
              {item.detail ? <div className="mt-1 text-xs text-muted-foreground">{item.detail}</div> : null}
            </div>
          </>
        );
        const itemClassName = cn(
          "flex min-w-0 items-start gap-3 bg-card p-4",
          item.href && "transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40",
          item.active && "bg-brand-soft",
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
