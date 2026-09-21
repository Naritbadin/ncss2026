import Link from "next/link";
import { ChevronRight, FilePlus2, Search } from "lucide-react";

import { WorkSectionNav } from "@/components/work-section-nav";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { canManageIncomingDocuments } from "@/lib/work-management";
import { formatIncomingReceipt } from "@/lib/incoming-document-receipts";
import { incomingDocumentPage, getWorkFormOptions, getWorkGroups } from "@/lib/work-management-data";
import { directorySearchParams, parseIncomingDocumentFilters } from "@/lib/work-directory";
import { PaginationControls, pageParam } from "@/components/pagination-controls";
import { incomingDocumentUrgencies } from "@/lib/incoming-document-urgency";

export const dynamic = "force-dynamic";
type Props = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

function shortThaiDate(value: string) {
  return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }).format(new Date(`${value}T00:00:00+07:00`));
}

export default async function IncomingDocumentsPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "executive", "teacher", "trainee"]);
  const params = directorySearchParams((await searchParams) ?? {});
  const filters = parseIncomingDocumentFilters(params);
  const canManage = canManageIncomingDocuments(user.role);
  const [{ workGroups }, result] = await Promise.all([
    canManage ? getWorkFormOptions() : getWorkGroups().then((workGroups) => ({ workGroups })),
    incomingDocumentPage(filters, user.id, user.role, pageParam(params.page)),
  ]);
  const documents = result.items;
  return <div className="space-y-6">
    <WorkSectionNav activeHref="/incoming-documents" role={user.role} />
    {params.cleanup === "pending" ? <p className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950" role="status">ลบรายการหนังสือแล้ว แต่ยังมีไฟล์รอลบ ระบบเก็บรายการไว้เพื่อลองใหม่ ตรวจสอบได้ที่เมนูคุณภาพข้อมูล</p> : null}
    <PageHeader title={canManage ? "หนังสือเข้า" : "หนังสือเข้าที่ได้รับมอบหมาย"} description={canManage ? "รับเลขหนังสือตามปี พ.ศ. และเชื่อมต่อไปยังงานที่รับผิดชอบ" : "รายการหนังสือที่คุณได้รับมอบหมายหรือเชื่อมกับงานของคุณ"} actions={canManage ? <Button asChild><Link href="/incoming-documents/new"><FilePlus2 className="h-4 w-4" />รับหนังสือ</Link></Button> : undefined} />
    <FilterToolbar><form className="grid gap-3 md:grid-cols-[minmax(14rem,2fr)_minmax(9rem,1fr)_minmax(9rem,1fr)_auto]">
      <FormField label="ค้นหา"><Input defaultValue={filters.q} name="q" placeholder="เลขรับ เลขที่หนังสือ เรื่อง หรือผู้ส่ง" /></FormField>
      <FormField label="ปีเลขรับ (พ.ศ.)"><Input defaultValue={filters.year ?? ""} inputMode="numeric" max="3000" min="2400" name="year" type="number" /></FormField>
      <FormField label="กลุ่มงาน"><Select defaultValue={filters.groupId ?? ""} name="groupId"><option value="">ทุกกลุ่มงาน</option>{workGroups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</Select></FormField>
      <div className="flex items-end gap-2"><SubmitButton pendingText="กำลังค้นหา..."><Search className="h-4 w-4" />ค้นหา</SubmitButton><Button asChild variant="ghost"><Link href="/incoming-documents">ล้าง</Link></Button></div>
    </form></FilterToolbar>
    <p className="text-sm text-muted-foreground">พบ {result.total.toLocaleString("th-TH")} รายการ</p>
    {documents.length ? (
      <div className="overflow-hidden rounded-xl bg-card shadow-sm">
        <div className="divide-y">
          {documents.map((document) => {
            const assignees = (document.assignee_names ?? "").split("||").filter(Boolean);
            const urgencyClass = document.urgency === "most_urgent"
              ? "border-destructive/25 bg-destructive/5 text-destructive"
              : document.urgency === "normal"
                ? "border-border bg-muted/40 text-muted-foreground"
                : "border-warning/30 bg-warning-soft text-warning-foreground";
            return (
              <Link className="group grid min-h-24 gap-3 px-4 py-4 hover:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-center sm:px-5" href={`/incoming-documents/${document.id}`} key={document.id}>
                <div>
                  <p className="text-xs text-muted-foreground">เลขรับ</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-brand-foreground">{formatIncomingReceipt(document.receipt_number, document.receipt_year_buddhist)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">รับเมื่อ {shortThaiDate(document.received_on)}</p>
                  <span className={`mt-2 inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${urgencyClass}`}>{incomingDocumentUrgencies[document.urgency]}</span>
                </div>
                <div className="min-w-0">
                  <p className="break-words font-semibold leading-6 group-hover:text-brand-foreground">{document.subject}</p>
                  <p className="mt-1 break-words text-sm text-muted-foreground">{document.document_number || "ไม่ระบุเลขที่หนังสือ"} · {document.sender || "ไม่ระบุผู้ส่ง"}</p>
                  <p className="mt-1 break-words text-xs text-muted-foreground">กลุ่มงาน {document.group_name} · ผู้รับผิดชอบ: {assignees.length ? assignees.join(", ") : "ยังไม่ได้มอบหมาย"}</p>
                </div>
                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <span className="text-xs text-muted-foreground">งานที่เชื่อม {document.work_count}</span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    ) : <EmptyState title="ยังไม่มีหนังสือเข้าที่ตรงกับตัวกรอง" description="เพิ่มหนังสือใหม่หรือลองเปลี่ยนคำค้นหา" />}
    <PaginationControls currentPage={result.page} total={result.total} pathname="/incoming-documents" params={params} />
  </div>;
}
