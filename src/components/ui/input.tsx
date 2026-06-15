import * as React from "react";

import { cn } from "@/lib/utils";

export function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      className={cn(
        "flex h-11 w-full rounded-md border border-input bg-white px-3 py-2 text-base text-card-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-[#82b9ae] focus-visible:ring-2 focus-visible:ring-ring/35 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 md:text-sm",
        className,
      )}
      {...props}
    />
  );
}
