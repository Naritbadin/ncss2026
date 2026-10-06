import { Archive } from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import { WorkFilterForm } from "@/components/work-filter-form";
import { WorkList } from "@/components/work-list";
import { WorkSectionNav } from "@/components/work-section-nav";
import { requireRole } from "@/lib/auth";
import { getWorkFormOptions, getWorkGroups, workDirectoryPage } from "@/lib/work-management-data";
import { directorySearchParams, parseWorkDirectoryFilters } from "@/lib/work-directory";
import { PaginationControls, pageParam } from "@/components/pagination-controls";

export const dynamic = "force-dynamic";
type Props = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

export default async function WorkArchivePage({ searchParams }: Props) {
  const user = await requireRole(["admin", "executive", "teacher", "trainee"]);
  const params = directorySearchParams((await searchParams) ?? {});
  const filters = parseWorkDirectoryFilters(params);
  const [options, result, workGroups] = await Promise.all([
    user.role === "admin" || user.role === "executive"
      ? getWorkFormOptions()
      : getWorkGroups().then((workGroups) => ({ assignees: [], incomingDocuments: [], workGroups })),
    workDirectoryPage({ actorId: user.id, archive: true, filters, role: user.role }, pageParam(params.page)),
    getWorkGroups(),
  ]);
  const items = result.items;
  return <div className="space-y-6">
    <WorkSectionNav activeHref="/work/archive" role={user.role} />
    <PageHeader title="คลังงาน" description="ค้นหางานทุกสถานะ รวมทั้งงานที่กำลังดำเนินการ สำเร็จ หรือซ่อนไว้" actions={<div className="flex h-11 w-11 items-center justify-center rounded-md bg-brand-soft text-brand-foreground"><Archive className="h-5 w-5" /></div>} />
    <WorkFilterForm assignees={options.assignees} filters={filters} resetHref="/work/archive" workGroups={workGroups} />
    <p className="text-sm text-muted-foreground">พบ {result.total} งานในคลัง</p>
    <WorkList archive items={items} />
    <PaginationControls currentPage={result.page} total={result.total} pathname="/work/archive" params={params} />
  </div>;
}
