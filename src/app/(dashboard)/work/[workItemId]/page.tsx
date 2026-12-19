import Link from "next/link";
import { ArrowLeft, CalendarDays, Eye, EyeOff, FileText, RotateCcw, Trash2, UsersRound } from "lucide-react";
import { notFound } from "next/navigation";

import { completeWorkItem, deleteWorkItemAdmin, setWorkItemHidden, setWorkItemStatus, updateWorkItem } from "@/actions/work-management";
import { InlineActionForm } from "@/components/inline-action-form";
import { WorkItemForm } from "@/components/work-item-form";
import { WorkSectionNav } from "@/components/work-section-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { PageHeader } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { formatIncomingReceipt } from "@/lib/incoming-document-receipts";
import { canManageWorkItems } from "@/lib/work-management";
import { getWorkFormOptions, getWorkItem } from "@/lib/work-management-data";
import { workStatusLabel } from "@/lib/work-directory";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ workItemId: string }> };

function displayDate(value: string | null) {
  if (!value) return "ไม่กำหนด";
  return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeZone: "Asia/Bangkok" }).format(new Date(`${value}T00:00:00+07:00`));
}

export default async function WorkDetailPage({ params }: Props) {
  const user = await requireRole(["admin", "executive", "teacher", "trainee"]);
  const id = Number((await params).workItemId);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const item = await getWorkItem(id, user.id, user.role);
  if (!item) notFound();
  const canManage = canManageWorkItems(user.role);
  const names = (item.assignee_names ?? "").split("||").filter(Boolean);
  const currentAssigneeIds = (item.assignee_ids ?? "").split(",").filter(Boolean).map(Number);
  const options = canManage ? await getWorkFormOptions(item.incoming_document_id, currentAssigneeIds, item.work_group_id) : null;
  return <div className="space-y-6">
    <WorkSectionNav activeHref={Boolean(item.is_hidden) ? "/work/archive" : "/work"} role={user.role} />
    <PageHeader title={item.title} description={`${item.group_name} · ${workStatusLabel(item.status)}`} actions={<Button asChild variant="outline"><Link href={Boolean(item.is_hidden) ? "/work/archive" : "/work"}><ArrowLeft className="h-4 w-4" />กลับรายการ</Link></Button>} />
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-6">
        <Card><CardHeader><CardTitle>รายละเอียด</CardTitle></CardHeader><CardContent className="space-y-5">
          <p className="whitespace-pre-line leading-7">{item.details || "ไม่มีรายละเอียดเพิ่มเติม"}</p>
          <dl className="grid gap-4 border-t pt-5 sm:grid-cols-2">
            <div><dt className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays className="h-4 w-4" />ช่วงวันที่</dt><dd className="mt-1 font-medium">{displayDate(item.start_date)}{item.end_date && item.end_date !== item.start_date ? ` – ${displayDate(item.end_date)}` : ""}</dd></div>
            <div><dt className="text-sm text-muted-foreground">เวลา</dt><dd className="mt-1 font-medium">{item.start_time || item.end_time ? `${item.start_time ?? "—"}${item.end_time ? ` – ${item.end_time}` : ""} น.` : "ไม่ระบุเวลา"}</dd></div>
            <div><dt className="flex items-center gap-2 text-sm text-muted-foreground"><UsersRound className="h-4 w-4" />ผู้รับผิดชอบ</dt><dd className="mt-1 font-medium">{names.length ? names.join(", ") : "ยังไม่ได้มอบหมาย"}</dd></div>
            <div><dt className="flex items-center gap-2 text-sm text-muted-foreground"><FileText className="h-4 w-4" />หนังสือเข้า</dt><dd className="mt-1 font-medium">{item.receipt_number && item.receipt_year_buddhist ? <><Link className="text-brand underline-offset-4 hover:underline" href={`/incoming-documents/${item.incoming_document_id}`}>เลขรับ {formatIncomingReceipt(item.receipt_number,item.receipt_year_buddhist)}{item.document_number ? ` · ${item.document_number}` : ""}</Link><span className="mt-1 block text-xs font-normal text-muted-foreground">เปิดหนังสือเพื่อดูรายละเอียดและดาวน์โหลดไฟล์แนบ</span></> : "ไม่ได้เชื่อมหนังสือเข้า"}</dd></div>
          </dl>
        </CardContent></Card>
        {canManage && options ? (
          <details className="rounded-xl bg-card shadow-sm">
            <summary className="min-h-14 cursor-pointer px-5 py-4 text-base font-semibold text-brand-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">แก้ไขรายละเอียดและผู้รับผิดชอบ</summary>
            <div className="border-t p-5">
              <WorkItemForm action={updateWorkItem} item={item} options={options} />
            </div>
          </details>
        ) : null}
      </div>
      <aside className="campus-sticky-below-shell space-y-4 xl:sticky xl:top-24 xl:self-start">
        <Card><CardHeader><CardTitle>สถานะงาน</CardTitle></CardHeader><CardContent className="space-y-4">
          <div className={item.status === "completed" ? "rounded-md bg-emerald-50 p-4 text-emerald-900" : "rounded-md bg-amber-50 p-4 text-amber-950"}><p className="font-semibold">{workStatusLabel(item.status)}</p><p className="mt-1 text-sm">{Boolean(item.is_hidden) ? "ซ่อนจากหน้าแรกและปฏิทินแล้ว" : Boolean(item.show_on_calendar) ? "แสดงในปฏิทินโรงเรียน" : "ไม่แสดงในปฏิทิน"}</p></div>
{canManage && item.status === "in_progress" ? <InlineActionForm refreshOnSuccess action={completeWorkItem} className="space-y-3" errorMessage="เปลี่ยนสถานะไม่สำเร็จ" successMessage="บันทึกว่างานสำเร็จแล้ว"><input name="id" type="hidden" value={item.id} /><label className="flex items-start gap-3 rounded-md border bg-surface-strong p-3 text-sm"><input className="mt-0.5 h-4 w-4 accent-primary" defaultChecked name="hideAfterCompletion" type="checkbox" /><span><span className="block font-medium">ซ่อนจากหน้าแรกและปฏิทิน</span><span className="mt-0.5 block text-xs text-muted-foreground">งานยังค้นหาได้ในคลังงาน</span></span></label><ConfirmSubmitButton className="w-full" confirmMessage="ยืนยันว่างานนี้สำเร็จแล้วหรือไม่" pendingText="กำลังบันทึก...">ทำเครื่องหมายว่าสำเร็จ</ConfirmSubmitButton></InlineActionForm> : null}
          {canManage && item.status === "completed" ? <InlineActionForm refreshOnSuccess action={setWorkItemStatus} errorMessage="เปิดงานอีกครั้งไม่สำเร็จ" successMessage="เปิดงานกลับมาดำเนินการแล้ว"><input name="id" type="hidden" value={item.id} /><input name="status" type="hidden" value="in_progress" /><SubmitButton className="w-full" pendingText="กำลังเปิดงาน..." variant="outline"><RotateCcw className="h-4 w-4" />เปิดงานอีกครั้ง</SubmitButton></InlineActionForm> : null}
          {canManage ? <InlineActionForm refreshOnSuccess action={setWorkItemHidden} errorMessage="เปลี่ยนการแสดงผลไม่สำเร็จ" successMessage={Boolean(item.is_hidden) ? "นำงานกลับมาแสดงแล้ว" : "ซ่อนงานแล้ว"}><input name="id" type="hidden" value={item.id} />{Boolean(item.is_hidden) ? null : <input name="isHidden" type="hidden" value="on" />}<SubmitButton className="w-full" pendingText="กำลังบันทึก..." variant="outline">{Boolean(item.is_hidden) ? <><Eye className="h-4 w-4" />นำกลับมาแสดง</> : <><EyeOff className="h-4 w-4" />ซ่อนงาน</>}</SubmitButton></InlineActionForm> : null}
          {user.role === "admin" ? <div className="border-t border-red-200 pt-4"><p className="text-sm font-semibold text-red-900">ลบงาน</p><p className="mt-1 text-xs leading-5 text-red-800">ลบข้อมูลถาวรและไม่สามารถกู้คืนได้</p><InlineActionForm refreshOnSuccess action={deleteWorkItemAdmin} className="mt-3" errorMessage="ลบงานไม่สำเร็จ อาจถูกลบไปแล้ว" successMessage="ลบงานแล้ว"><input name="id" type="hidden" value={item.id} /><ConfirmSubmitButton className="w-full" confirmMessage="ยืนยันลบงานนี้ถาวรใช่ไหม? การดำเนินการนี้กู้คืนไม่ได้" pendingText="กำลังลบ..." variant="destructive"><Trash2 className="h-4 w-4" />ลบงาน</ConfirmSubmitButton></InlineActionForm></div> : null}
        </CardContent></Card>
      </aside>
    </div>
  </div>;
}
