import * as React from "react";

import { cn } from "@/lib/utils";

export function MobileActionBar({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "sticky bottom-3 z-20 rounded-lg border bg-card/95 p-3 shadow-sm backdrop-blur-sm md:static md:border-0 md:bg-transparent md:p-0 md:shadow-none",
        className,
      )}
    >
      {children}
    </div>
  );
}
