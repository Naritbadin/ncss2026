import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/utils";

export function SchoolHomeLink({
  className,
  compact = false,
  href,
  schoolName,
  subtitle,
}: {
  className?: string;
  compact?: boolean;
  href: string;
  schoolName: string;
  subtitle?: string;
}) {
  return (
    <Link
      aria-label={`กลับหน้าหลัก ${schoolName}`}
      className={cn(
        compact
          ? "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-brand-border bg-brand-soft p-1.5 transition-colors hover:border-brand-border-strong hover:bg-brand-soft-hover"
          : "group -mx-2 flex min-h-11 min-w-0 items-center gap-3 rounded-md px-2 py-1 transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        className,
      )}
      href={href}
    >
      <span className={cn(
        "flex shrink-0 items-center justify-center rounded-md border border-brand-border bg-brand-soft p-1.5",
        compact ? "h-9 w-9 border-0 p-1" : "h-10 w-10 group-hover:border-brand-border-strong",
      )}>
        <Image
          alt=""
          aria-hidden="true"
          className="h-full w-full object-contain"
          height={48}
          src="/ncss-logo.png"
          width={48}
        />
      </span>
      {compact ? null : (
        <span className="min-w-0">
          <span className="block font-semibold">NCSS 2026</span>
          <span className="block max-w-36 truncate text-xs text-muted-foreground">{subtitle ?? schoolName}</span>
        </span>
      )}
    </Link>
  );
}
