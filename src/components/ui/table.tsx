import * as React from "react";

import { cn } from "@/lib/utils";

type TableProps = React.ComponentProps<"table"> & {
  containerClassName?: string;
  scrollLabel?: string;
};

export function Table({
  className,
  containerClassName,
  scrollLabel = "ตารางข้อมูล",
  ...props
}: TableProps) {
  return (
    <div
      aria-label={scrollLabel}
      className={cn(
        "w-full overflow-x-auto rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        containerClassName,
      )}
      role="region"
      tabIndex={0}
    >
      <table className={cn("w-full caption-bottom text-sm", className)} {...props} />
    </div>
  );
}

export function TableHeader({
  className,
  ...props
}: React.ComponentProps<"thead">) {
  return (
    <thead
      className={cn(
        "sticky top-0 z-10 bg-table-header text-card-foreground [&_tr]:border-b [&_tr]:bg-transparent [&_tr]:hover:bg-transparent [&_tr]:focus-within:bg-transparent",
        className,
      )}
      {...props}
    />
  );
}

export function TableBody({
  className,
  ...props
}: React.ComponentProps<"tbody">) {
  return <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

export function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      className={cn(
        "border-b bg-card even:bg-table-row-stripe transition-colors hover:bg-table-row-hover focus-within:bg-table-row-hover",
        className,
      )}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      className={cn(
        "h-11 whitespace-nowrap px-4 text-left align-middle font-medium text-muted-foreground",
        className,
      )}
      scope="col"
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return <td className={cn("px-4 py-3 align-middle", className)} {...props} />;
}
