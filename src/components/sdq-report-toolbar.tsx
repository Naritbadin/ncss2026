import { Columns3, Download, Search, X } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type ViewOption = { href: string; label: string; value: string };

type Props = {
  action: string;
  clearHref: string;
  exportHref: string;
  exportScope: string;
  hiddenParams: Record<string, string>;
  placeholder: string;
  query: string;
  resetHref: string;
  view: string;
  viewOptions: ViewOption[];
};

export function SdqReportToolbar({
  action,
  clearHref,
  exportHref,
  exportScope,
  hiddenParams,
  placeholder,
  query,
  resetHref,
  view,
  viewOptions,
}: Props) {
  return (
    <FilterToolbar className="space-y-4" label="ค้นหาและกำหนดมุมมองรายงาน SDQ">
      <form action={action} className="flex flex-col gap-3 sm:flex-row">
        {Object.entries(hiddenParams).map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />)}
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">ค้นหารายงาน SDQ</span>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" defaultValue={query} maxLength={80} name="q" placeholder={placeholder} />
        </label>
        <Button type="submit"><Search aria-hidden="true" className="h-4 w-4" />ค้นหา</Button>
        {query ? <Button asChild type="button" variant="outline"><Link href={clearHref}><X aria-hidden="true" className="h-4 w-4" />ล้างคำค้นหา</Link></Button> : null}
      </form>

      <div className="flex flex-col gap-3 border-t pt-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
          <span className="flex shrink-0 items-center gap-2 text-sm font-medium"><Columns3 aria-hidden="true" className="h-4 w-4" />มุมมองตาราง</span>
          <nav aria-label="เลือกคอลัมน์รายงาน SDQ" className="flex gap-2 overflow-x-auto pb-1 sm:pb-0">
            {viewOptions.map((option) => (
              <Link
                aria-current={view === option.value ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center rounded-md border bg-card px-3 text-sm font-medium hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  view === option.value && "border-brand bg-brand-soft text-brand-foreground",
                )}
                href={option.href}
                key={option.value}
              >
                {option.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button asChild className="shrink-0" variant="ghost">
            <Link href={resetHref}><X aria-hidden="true" className="h-4 w-4" />ล้างตัวกรองทั้งหมด</Link>
          </Button>
          <p className="text-xs leading-5 text-muted-foreground">{exportScope}</p>
          <Button asChild className="shrink-0" variant="outline">
            <Link href={exportHref}><Download aria-hidden="true" className="h-4 w-4" />Export CSV</Link>
          </Button>
        </div>
      </div>
    </FilterToolbar>
  );
}
