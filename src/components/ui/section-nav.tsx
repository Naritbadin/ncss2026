import Link from "next/link";

import { cn } from "@/lib/utils";

export type SectionNavItem = {
  href: string;
  label: string;
};

export function SectionNav({
  activeHref,
  className,
  items,
  label = "หมวดข้อมูล",
}: {
  activeHref?: string;
  className?: string;
  items: SectionNavItem[];
  label?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "campus-sticky-below-shell sticky top-[8.25rem] z-10 flex gap-1 overflow-x-auto rounded-xl border bg-card p-1.5 shadow-sm lg:top-20",
        className,
      )}
    >
      {items.map((item) => (
        <Link
          aria-current={activeHref === item.href ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-brand-soft hover:text-brand-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
            activeHref === item.href && "bg-primary text-primary-foreground shadow-sm",
          )}
          href={item.href}
          key={item.href}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
