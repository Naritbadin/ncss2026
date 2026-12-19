import * as React from "react";

import { cn } from "@/lib/utils";

export function FilterToolbar({
  children,
  className,
  label = "ตัวกรองข้อมูล",
}: {
  children: React.ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <section
      aria-label={label}
      className={cn("report-filter rounded-xl border bg-surface-strong p-4 sm:p-5", className)}
    >
      {children}
    </section>
  );
}
