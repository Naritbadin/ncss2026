import Link from "next/link";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { WorkFilterForm } from "@/components/work-filter-form";
import { WorkList } from "@/components/work-list";
import { WorkSectionNav } from "@/components/work-section-nav";
import { requireRole } from "@/lib/auth";
import { canManageWorkItems } from "@/lib/work-management";
import { getWorkFormOptions, getWorkGroups, workDirectoryPage } from "@/lib/work-management-data";
import { directorySearchParams, parseWorkDirectoryFilters } from "@/lib/work-directory";
import { PaginationControls, pageParam } from "@/components/pagination-controls";

export const dynamic = "force-dynamic";
type Props = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

export default async function WorkPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "executive", "teacher", "trainee"]);
  const params = directorySearchParams((await searchParams) ?? {});
  const filters = parseWorkDirectoryFilters(params);
  const canManage = canManageWorkItems(user.role);
  const [options, result, workGroups] = await Promise.all([
    canManage ? getWorkFormOptions() : getWorkGroups().then((workGroups) => ({ assignees: [], incomingDocuments: [], workGroups })),
    workDirectoryPage({ actorId: user.id, filters, role: user.role }, pageParam(params.page)),
    getWorkGroups(),
  ]);
  const items = result.items;
  return <div className="space-y-6">
    <WorkSectionNav activeHref="/work" role={user.role} />
    <PageHeader title={canManage ? "งานของโรงเรียน" : "งานที่ได้รับมอบหมาย"} description={canManage ? "มอบหมาย ติดตาม และจัดการงานจากจุดเดียว" : "ดูรายละเอียดและกำหนดการของงานที่คุณรับผิดชอบ"} actions={canManage ? <Button asChild><Link href="/work/new"><Plus className="h-4 w-4" />เพิ่มงาน</Link></Button> : undefined} />
    <WorkFilterForm assignees={options.assignees} filters={filters} resetHref="/work" workGroups={workGroups} />
    <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">พบ {result.total} งาน</p><p className="hidden text-xs text-muted-foreground sm:block">เรียงงานที่กำลังดำเนินการและใกล้ถึงกำหนดก่อน</p></div>
    <WorkList items={items} />
    <PaginationControls currentPage={result.page} total={result.total} pathname="/work" params={params} />
  </div>;
}
