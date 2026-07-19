import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { pageCount } from "@/lib/pagination";

export { pageParam } from "@/lib/pagination";

type SearchParams = Record<string, string | undefined>;

type PaginationControlsProps = {
  currentPage: number;
  pageParamName?: string;
  pageSize?: number;
  params?: SearchParams;
  pathname: string;
  total: number;
};

function pageHref(
  pathname: string,
  params: SearchParams | undefined,
  page: number,
  pageParamName: string,
) {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params ?? {})) {
    if (key === pageParamName || value === undefined || value === "") continue;
    search.set(key, value);
  }

  if (page > 1) search.set(pageParamName, String(page));
  const query = search.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function PaginationControls({
  currentPage,
  pageParamName = "page",
  pageSize = 25,
  params,
  pathname,
  total,
}: PaginationControlsProps) {
  const totalPages = pageCount(total, pageSize);
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const rangeStart = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, total);
  const hasPrevious = safePage > 1;
  const hasNext = safePage < totalPages;

  return (
    <div className="flex flex-col gap-3 border-t px-4 py-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <p>
        แสดง {rangeStart.toLocaleString("th-TH")}-{rangeEnd.toLocaleString("th-TH")} จากทั้งหมด{" "}
        <span className="font-medium text-foreground">{total.toLocaleString("th-TH")}</span> รายการ
      </p>
      <div className="flex items-center gap-2">
        {hasPrevious ? (
          <Button asChild size="sm" variant="outline">
            <Link href={pageHref(pathname, params, safePage - 1, pageParamName)}>
              <ChevronLeft className="h-4 w-4" />
              ก่อนหน้า
            </Link>
          </Button>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex min-h-11 items-center gap-1 rounded-md border bg-muted/50 px-3 text-muted-foreground"
          >
            <ChevronLeft className="h-4 w-4" />
            ก่อนหน้า
          </span>
        )}
        <span className="min-w-20 text-center tabular-nums">
          {safePage.toLocaleString("th-TH")} / {totalPages.toLocaleString("th-TH")}
        </span>
        {hasNext ? (
          <Button asChild size="sm" variant="outline">
            <Link href={pageHref(pathname, params, safePage + 1, pageParamName)}>
              ถัดไป
              <ChevronRight className="h-4 w-4" />
            </Link>
          </Button>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex min-h-11 items-center gap-1 rounded-md border bg-muted/50 px-3 text-muted-foreground"
          >
            ถัดไป
            <ChevronRight className="h-4 w-4" />
          </span>
        )}
      </div>
    </div>
  );
}
