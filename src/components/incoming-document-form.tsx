import { InlineActionForm } from "@/components/inline-action-form";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { incomingDocumentUrgencies } from "@/lib/incoming-document-urgency";
import type { IncomingDocumentRow, StaffOption, WorkGroupOption } from "@/lib/work-management-data";

export function IncomingDocumentForm({
  action,
  defaultReceivedOn,
  document,
  assignees,
  workGroups,
}: {
  assignees: StaffOption[];
  action: (formData: FormData) => Promise<unknown>;
  defaultReceivedOn?: string;
  document?: IncomingDocumentRow;
  workGroups: WorkGroupOption[];
}) {
  const selectedAssignees = new Set(document?.assigneeIdList ?? (document?.assignee_ids ?? "").split(",").filter(Boolean).map(Number));
  return (
    <InlineActionForm action={action} refreshOnSuccess className="grid gap-5 lg:grid-cols-2" errorMessage="บันทึกหนังสือเข้าไม่สำเร็จ กรุณาตรวจข้อมูล ผู้รับผิดชอบ และไฟล์แนบอีกครั้ง" successMessage={document ? "บันทึกการแก้ไขหนังสือเข้าแล้ว" : "รับหนังสือเข้าแล้ว"}>
      {document ? <input name="id" type="hidden" value={document.id} /> : null}
      <FormField label="วันที่รับ" required><Input defaultValue={document?.received_on ?? defaultReceivedOn ?? ""} name="receivedOn" required type="date" /></FormField>
      <FormField label="กลุ่มงาน" required>
        <Select defaultValue={document ? String(workGroups.find((group) => group.name === document.group_name)?.id ?? "") : ""} name="workGroupId" required>
          <option disabled value="">เลือกกลุ่มงาน</option>
          {workGroups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
        </Select>
      </FormField>
      <FormField className="lg:col-span-2" label="เรื่อง" required><Input defaultValue={document?.subject ?? ""} maxLength={255} name="subject" required /></FormField>
      <FormField label="เลขที่หนังสือ"><Input defaultValue={document?.document_number ?? ""} maxLength={120} name="documentNumber" placeholder="เช่น ศธ 04001/123" /></FormField>
      <FormField label="วันที่หนังสือ"><Input defaultValue={document?.document_date ?? ""} name="documentDate" type="date" /></FormField>
      <FormField label="ความเร่งด่วน"><Select name="urgency" defaultValue={document?.urgency ?? "normal"}>{Object.entries(incomingDocumentUrgencies).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></FormField>
      <FormField className="lg:col-span-2" label="จากหน่วยงาน/ผู้ส่ง"><Input defaultValue={document?.sender ?? ""} maxLength={255} name="sender" /></FormField>
      <FormField className="lg:col-span-2" label="หมายเหตุ"><textarea className="min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" defaultValue={document?.note ?? ""} maxLength={4000} name="note" /></FormField>
      <fieldset className="lg:col-span-2">
        <legend className="text-sm font-medium">ผู้รับผิดชอบ</legend>
        <p className="mt-1 text-xs text-muted-foreground">ผู้ที่ได้รับมอบหมายจะเปิดดูรายละเอียดหนังสือและไฟล์แนบได้ และจะถูกเลือกให้อัตโนมัติเมื่อสร้างงานจากหนังสือนี้</p>
        <div className="mt-2 grid max-h-56 gap-1 overflow-y-auto rounded-md border bg-slate-50 p-2 sm:grid-cols-2">
          {assignees.map((person) => (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-white" key={person.id}>
              <input defaultChecked={selectedAssignees.has(Number(person.id))} className="h-4 w-4 accent-primary" name="assigneeIds" type="checkbox" value={person.id} />
              <span>{person.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <FormField className="lg:col-span-2" label="ไฟล์หนังสือ/เอกสารแนบ" hint="รองรับ PDF, DOC, DOCX, JPG, PNG และ WebP · ไม่เกิน 10 ไฟล์ ไฟล์ละ 10 MB รวมไม่เกิน 50 MB">
        <Input accept=".pdf,.doc,.docx,.jpeg,image/jpeg,image/png,image/webp" multiple name="attachments" type="file" />
      </FormField>
      <SubmitButton className="w-full sm:w-fit lg:col-span-2" pendingText="กำลังบันทึก...">{document ? "บันทึกการแก้ไข" : "รับหนังสือ"}</SubmitButton>
    </InlineActionForm>
  );
}
