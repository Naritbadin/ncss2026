import Link from "next/link";
import { ArrowLeft, BriefcaseBusiness, Download, FileText, Plus, Trash2, UsersRound } from "lucide-react";
import { notFound } from "next/navigation";

import { deleteIncomingDocumentAdmin, updateIncomingDocument } from "@/actions/work-management";
import { IncomingDocumentForm } from "@/components/incoming-document-form";
import { InlineActionForm } from "@/components/inline-action-form";
import { WorkSectionNav } from "@/components/work-section-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { PageHeader } from "@/components/ui/page-header";
import { requireRole } from "@/lib/auth";
import { formatIncomingReceipt } from "@/lib/incoming-document-receipts";
import { incomingDocumentUrgencies } from "@/lib/incoming-document-urgency";
import { canManageIncomingDocuments } from "@/lib/work-management";
import { getIncomingDocument, getIncomingDocumentAttachments, getWorkFormOptions, getWorkItems } from "@/lib/work-management-data";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ documentId: string }> };

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDocumentDate(value: string | null) {
  if (!value) return "ไม่ระบุ";
  return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeZone: "Asia/Bangkok" }).format(new Date(`${value}T00:00:00+07:00`));
}

export default async function IncomingDocumentDetailPage({ params }: Props) {
  const user = await requireRole(["admin", "executive", "teacher", "trainee"]);
  const id = Number((await params).documentId);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const document = await getIncomingDocument(id, user.id, user.role);
  if (!document) notFound();

  const canManage = canManageIncomingDocuments(user.role);
  const [attachments, linked, options] = await Promise.all([
    getIncomingDocumentAttachments(id),
    getWorkItems({
      actorId: user.id,
      filters: { assigneeId: null, endDate: null, groupId: null, q: "", startDate: null, status: "all", year: null },
      includeHidden: true,
      incomingDocumentId: id,
      role: user.role,
    }),
    canManage ? getWorkFormOptions(null, document.assigneeIdList, document.work_group_id) : Promise.resolve(null),
  ]);
  const responsibleNames = (document.assignee_names ?? "").split("||").filter(Boolean);
  const backHref = "/incoming-documents";
  return <div className="space-y-6">
    <WorkSectionNav activeHref="/incoming-documents" role={user.role} />
    <PageHeader
      title={document.subject}
      description={`เลขรับ ${formatIncomingReceipt(document.receipt_number, document.receipt_year_buddhist)} · ${incomingDocumentUrgencies[document.urgency]} · ${document.group_name}`}
      actions={<Button asChild variant="outline"><Link href={backHref}><ArrowLeft className="h-4 w-4" />กลับรายการ</Link></Button>}
    />
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>รายละเอียดหนังสือเข้า</CardTitle>
            <CardDescription>ตรวจเลขรับ ผู้ส่ง และผู้รับผิดชอบก่อนเปิดไฟล์หรืออ่านงานที่เชื่อม</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div><dt className="text-sm text-muted-foreground">วันที่รับ</dt><dd className="mt-1 font-medium">{formatDocumentDate(document.received_on)}</dd></div>
              <div><dt className="text-sm text-muted-foreground">เลขรับ</dt><dd className="mt-1 font-medium">{formatIncomingReceipt(document.receipt_number, document.receipt_year_buddhist)}</dd></div>
              <div><dt className="text-sm text-muted-foreground">เลขที่หนังสือ</dt><dd className="mt-1 font-medium">{document.document_number || "ไม่ระบุ"}</dd></div>
              <div><dt className="text-sm text-muted-foreground">วันที่หนังสือ</dt><dd className="mt-1 font-medium">{formatDocumentDate(document.document_date)}</dd></div>
              <div className="sm:col-span-2"><dt className="text-sm text-muted-foreground">จากหน่วยงาน/ผู้ส่ง</dt><dd className="mt-1 font-medium">{document.sender || "ไม่ระบุ"}</dd></div>
              <div className="sm:col-span-2"><dt className="flex items-center gap-2 text-sm text-muted-foreground"><UsersRound className="h-4 w-4" />ผู้รับผิดชอบ</dt><dd className="mt-1 font-medium">{responsibleNames.length ? responsibleNames.join(", ") : "ยังไม่ได้มอบหมาย"}</dd></div>
              <div className="sm:col-span-2"><dt className="text-sm text-muted-foreground">หมายเหตุ</dt><dd className="mt-1 whitespace-pre-line leading-7">{document.note || "ไม่มีหมายเหตุ"}</dd></div>
            </dl>
          </CardContent>
        </Card>
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5 text-brand" />ไฟล์หนังสือและเอกสารแนบ</CardTitle><CardDescription>ดาวน์โหลดไฟล์ต้นฉบับได้จากรายการด้านล่าง</CardDescription></CardHeader><CardContent>
          {attachments.length ? <ul className="divide-y rounded-lg border">{attachments.map((attachment) => <li className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4" key={attachment.id}><div className="min-w-0"><p className="break-all text-sm font-medium">{attachment.original_filename}</p><p className="mt-1 text-xs text-muted-foreground">{formatBytes(Number(attachment.size_bytes))} · {attachment.created_at}</p></div><Button asChild className="w-full sm:w-auto" size="sm" variant="outline"><a download href={`/incoming-documents/attachments/${attachment.id}`}><Download className="h-4 w-4" />ดาวน์โหลด</a></Button></li>)}</ul> : <div className="rounded-lg border border-dashed bg-muted/30 p-5 text-center text-sm text-muted-foreground">ยังไม่มีไฟล์แนบ{canManage ? " · เปิดแก้ไขหนังสือด้านล่างเพื่อเพิ่มไฟล์" : ""}</div>}
        </CardContent></Card>
        {canManage && options ? (
          <details className="rounded-xl bg-card shadow-sm">
            <summary className="min-h-14 cursor-pointer px-5 py-4 text-base font-semibold text-brand-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">แก้ไขข้อมูลหนังสือและเพิ่มไฟล์แนบ</summary>
            <div className="border-t p-5">
              <p className="mb-5 text-sm text-muted-foreground">ไฟล์ที่แนบไว้เดิมจะยังคงอยู่ เมื่อเลือกไฟล์ใหม่ ระบบจะเพิ่มต่อท้าย</p>
              <IncomingDocumentForm action={updateIncomingDocument} assignees={options.assignees} document={document} workGroups={options.workGroups} />
            </div>
          </details>
        ) : null}
        {user.role === "admin" ? <Card className="border-red-200 bg-red-50/40"><CardHeader><CardTitle className="flex items-center gap-2 text-red-900"><Trash2 className="h-5 w-5" />ลบหนังสือเข้า</CardTitle><CardDescription className="text-red-800">การลบเป็นการลบข้อมูลหนังสือและไฟล์แนบถาวร และไม่สามารถกู้คืนได้</CardDescription></CardHeader><CardContent>
          {linked.length ? <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">ยังลบไม่ได้ เพราะหนังสือนี้เชื่อมกับ {linked.length} งาน กรุณาลบงานที่เชื่อมโยงจากหน้ารายละเอียดงานก่อน</p> : <InlineActionForm action={deleteIncomingDocumentAdmin} errorMessage="ลบหนังสือเข้าไม่สำเร็จ อาจมีงานเชื่อมโยงอยู่หรือข้อมูลถูกลบไปแล้ว" successMessage="ลบหนังสือเข้าแล้ว"><input name="id" type="hidden" value={document.id} /><ConfirmSubmitButton className="w-full sm:w-fit" confirmMessage="ยืนยันลบหนังสือเข้าและไฟล์แนบถาวรใช่ไหม? การดำเนินการนี้กู้คืนไม่ได้" pendingText="กำลังลบ..." variant="destructive"><Trash2 className="h-4 w-4" />ลบหนังสือเข้า</ConfirmSubmitButton></InlineActionForm>}
        </CardContent></Card> : null}
      </div>
      <aside className="campus-sticky-below-shell space-y-4 xl:sticky xl:top-24 xl:self-start">
        <Card><CardHeader><CardTitle>ผู้รับผิดชอบ</CardTitle></CardHeader><CardContent className="space-y-3"><div className="rounded-lg bg-brand-soft p-4 text-sm leading-6">{responsibleNames.length ? responsibleNames.join(", ") : "ยังไม่ได้มอบหมาย"}</div>{canManage ? <p className="text-xs text-muted-foreground">ผู้รับผิดชอบจะเห็นหนังสือนี้และดาวน์โหลดไฟล์ได้</p> : null}</CardContent></Card>
        <Card><CardHeader><CardTitle>งานที่เชื่อมโยง</CardTitle></CardHeader><CardContent className="space-y-3"><p className="text-sm text-muted-foreground">หนังสือนี้เชื่อมกับ {linked.length} งาน</p>{linked.map((item) => <Link className="block rounded-md border px-3 py-3 text-sm font-medium hover:bg-muted" href={`/work/${item.id}`} key={item.id}>{item.title}</Link>)}{canManage ? <Button asChild className="w-full"><Link href={`/work/new?documentId=${id}`}><Plus className="h-4 w-4" />สร้างงานจากหนังสือ</Link></Button> : null}{!linked.length ? <div className="flex items-start gap-2 rounded-md bg-surface-strong p-3 text-sm text-muted-foreground"><BriefcaseBusiness className="mt-0.5 h-4 w-4 shrink-0" />ยังไม่มีงานที่เชื่อมกับหนังสือนี้</div> : null}</CardContent></Card>
      </aside>
    </div>
  </div>;
}
