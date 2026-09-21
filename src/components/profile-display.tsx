import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export function ProfileSummaryItem({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-foreground">
        <Icon aria-hidden="true" className="h-4.5 w-4.5" />
      </span>
      <div className="min-w-0 pt-0.5">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-0.5 break-words font-semibold leading-6 text-card-foreground">{value}</p>
      </div>
    </div>
  );
}

export function ProfileSection({
  children,
  icon: Icon,
  id,
  title,
}: {
  children: React.ReactNode;
  icon: LucideIcon;
  id?: string;
  title: string;
}) {
  return (
    <section className="scroll-mt-24 space-y-3" id={id}>
      <h2 className="flex items-center gap-2.5 text-lg font-semibold text-foreground">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand-foreground">
          <Icon aria-hidden="true" className="h-4.5 w-4.5" />
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function ProfileDefinitionList({
  columns = "two",
  items,
}: {
  columns?: "one" | "two";
  items: [string, string][];
}) {
  return (
    <dl
      className={cn(
        "overflow-hidden rounded-xl border bg-card shadow-xs",
        columns === "two" && "grid md:grid-cols-2",
      )}
    >
      {items.map(([label, value], index) => (
        <div
          className={cn(
            "grid min-h-16 gap-1 border-b px-4 py-3.5 last:border-b-0 sm:grid-cols-[minmax(112px,0.8fr)_minmax(0,1.2fr)] sm:items-baseline sm:gap-4 sm:px-5",
            columns === "two" && "md:last:border-b-0 md:odd:border-r md:[&:nth-last-child(2):nth-child(odd)]:border-b-0",
            "bg-card",
          )}
          key={`${label}-${index}`}
        >
          <dt className="text-sm leading-6 text-muted-foreground">{label}</dt>
          <dd className="break-words font-medium leading-6 text-card-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
