import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { createWorkItemAndRedirect } from "@/actions/work-management";
import { WorkItemForm } from "@/components/work-item-form";
import { WorkSectionNav } from "@/components/work-section-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireRole } from "@/lib/auth";
import { formatIncomingReceipt } from "@/lib/incoming-document-receipts";
import { getIncomingDocument, getWorkFormOptions, type IncomingDocumentOption } from "@/lib/work-management-data";

export const dynamic = "force-dynamic";
type Props = { searchParams?: Promise<{ documentId?: string }> };

export default async function NewWorkPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "executive"]);
  const options = await getWorkFormOptions();
  const requestedDocumentId = Number((await searchParams)?.documentId);
  const requestedDocument = Number.isSafeInteger(requestedDocumentId) && requestedDocumentId > 0 ? requestedDocumentId : null;
  const sourceDocument = requestedDocument ? await getIncomingDocument(requestedDocument, user.id, user.role) : null;
  const defaultIncomingDocumentId = sourceDocument?.id ?? null;
  const formOptions = sourceDocument && !options.incomingDocuments.some((document) => Number(document.id) === sourceDocument.id)
    ? {
        ...options,
        incomingDocuments: [{ id: sourceDocument.id, label: `${formatIncomingReceipt(sourceDocument.receipt_number, sourceDocument.receipt_year_buddhist)} · ${sourceDocument.subject}` } as IncomingDocumentOption, ...options.incomingDocuments],
      }
    : options;
  return <div className="space-y-6">
    <WorkSectionNav activeHref="/work" role={user.role} />
    <PageHeader title="เพิ่มงาน" description="กำหนดผู้รับผิดชอบ วันที่ และเลือกว่าจะแสดงในปฏิทินหรือไม่" actions={<Button asChild variant="outline"><Link href="/work"><ArrowLeft className="h-4 w-4" />กลับรายการงาน</Link></Button>} />
    {sourceDocument ? (
      <div className="rounded-xl border border-brand-border bg-brand-soft p-4 text-sm text-brand-foreground">
        <p className="font-semibold">สร้างงานจากหนังสือเลขรับ {formatIncomingReceipt(sourceDocument.receipt_number, sourceDocument.receipt_year_buddhist)}</p>
        <p className="mt-1">{sourceDocument.subject}</p>
        <p className="mt-2 text-xs">{sourceDocument.assigneeIdList?.length
          ? "ระบบเลือกผู้รับผิดชอบจากหนังสือเข้าให้แล้ว ตรวจสอบรายชื่อก่อนบันทึกงาน"
          : "หนังสือนี้ยังไม่มีผู้รับผิดชอบ กรุณาเลือกผู้รับผิดชอบงานก่อนบันทึก"}</p>
      </div>
    ) : null}
    <Card><CardHeader><CardTitle>รายละเอียดงาน</CardTitle></CardHeader><CardContent><WorkItemForm action={createWorkItemAndRedirect} defaultAssigneeIds={sourceDocument?.assigneeIdList} defaultIncomingDocumentId={defaultIncomingDocumentId} options={formOptions} /></CardContent></Card>
  </div>;
}
