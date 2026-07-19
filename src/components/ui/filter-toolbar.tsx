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
      className={cn("rounded-lg border bg-card p-4", className)}
    >
      {children}
    </section>
  );
}
