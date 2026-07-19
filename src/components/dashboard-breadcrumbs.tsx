import { ChevronRight } from "lucide-react";
import Link from "next/link";

export type DashboardBreadcrumbItem = {
  href?: string;
  label: string;
};

export function DashboardBreadcrumbs({ items }: { items: DashboardBreadcrumbItem[] }) {
  return (
    <nav aria-label="เส้นทางหน้าปัจจุบัน">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        {items.map((item, index) => (
          <li className="flex items-center gap-1" key={`${item.label}-${index}`}>
            {index ? <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" /> : null}
            {item.href ? (
              <Link className="rounded-sm hover:text-foreground hover:underline" href={item.href}>
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="font-medium text-foreground">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
