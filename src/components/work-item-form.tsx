import { InlineActionForm } from "@/components/inline-action-form";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import type { WorkFormOptions, WorkItemRow } from "@/lib/work-management-data";
import { mergeDefaultAssigneeIds } from "@/lib/incoming-document-access";

export function WorkItemForm({
  action,
  defaultAssigneeIds,
  defaultIncomingDocumentId,
  item,
  options,
}: {
  action: (formData: FormData) => Promise<unknown>;
  defaultAssigneeIds?: number[];
  defaultIncomingDocumentId?: number | null;
  item?: WorkItemRow;
  options: WorkFormOptions;
}) {
  const selectedAssignees = new Set(mergeDefaultAssigneeIds(
    (item?.assignee_ids ?? "").split(",").filter(Boolean).map(Number),
    defaultAssigneeIds ?? [],
  ));
  return (
    <InlineActionForm
      action={action}
      refreshOnSuccess
      className="grid gap-5 lg:grid-cols-2"
      errorMessage="บันทึกงานไม่สำเร็จ กรุณาตรวจข้อมูล ผู้รับผิดชอบ และช่วงวันที่"
      successMessage={item ? "บันทึกการแก้ไขงานแล้ว" : "เพิ่มงานแล้ว"}
    >
      {item ? <input name="id" type="hidden" value={item.id} /> : null}
      <FormField className="lg:col-span-2" label="ชื่องาน" required>
        <Input defaultValue={item?.title ?? ""} maxLength={255} name="title" required />
      </FormField>
      <FormField label="กลุ่มงาน" required>
        <Select defaultValue={item ? String(options.workGroups.find((group) => group.name === item.group_name)?.id ?? "") : ""} name="workGroupId" required>
          <option disabled value="">เลือกกลุ่มงาน</option>
          {options.workGroups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
        </Select>
      </FormField>
      <FormField label="เชื่อมกับหนังสือเข้า">
        <Select defaultValue={item?.incoming_document_id ? String(item.incoming_document_id) : defaultIncomingDocumentId ? String(defaultIncomingDocumentId) : ""} name="incomingDocumentId">
          <option value="">ไม่เชื่อมหนังสือเข้า</option>
          {options.incomingDocuments.map((document) => <option key={document.id} value={document.id}>{document.label}</option>)}
        </Select>
      </FormField>
      <FormField className="lg:col-span-2" label="รายละเอียด">
        <textarea className="min-h-28 w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" defaultValue={item?.details ?? ""} maxLength={8000} name="details" />
      </FormField>
      <fieldset className="lg:col-span-2">
        <legend className="text-sm font-medium">ผู้รับผิดชอบ <span aria-hidden="true" className="text-destructive">*</span></legend>
        <p className="mt-1 text-xs text-muted-foreground">เลือกได้มากกว่าหนึ่งคน ผู้ที่ได้รับมอบหมายจะเห็นงานนี้ในเมนูงาน</p>
        <div className="mt-2 grid max-h-56 gap-1 overflow-y-auto rounded-md border bg-slate-50 p-2 sm:grid-cols-2">
          {options.assignees.map((person) => (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-white" key={person.id}>
              <input defaultChecked={selectedAssignees.has(Number(person.id))} className="h-4 w-4 accent-primary" name="assigneeIds" type="checkbox" value={person.id} />
              <span>{person.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <FormField label="วันที่เริ่ม">
        <Input defaultValue={item?.start_date ?? ""} name="startDate" type="date" />
      </FormField>
      <FormField label="วันที่สิ้นสุด">
        <Input defaultValue={item?.end_date ?? ""} name="endDate" type="date" />
      </FormField>
      <FormField label="เวลาเริ่ม (ไม่บังคับ)">
        <Input defaultValue={item?.start_time ?? ""} name="startTime" type="time" />
      </FormField>
      <FormField label="เวลาสิ้นสุด (ไม่บังคับ)">
        <Input defaultValue={item?.end_time ?? ""} name="endTime" type="time" />
      </FormField>
      <label className="flex min-h-11 items-start gap-3 rounded-md border bg-slate-50 px-4 py-3 lg:col-span-2">
        <input defaultChecked={Boolean(item?.show_on_calendar)} className="mt-0.5 h-4 w-4 accent-primary" name="showOnCalendar" type="checkbox" />
        <span><span className="block text-sm font-medium">แสดงงานนี้ในปฏิทินโรงเรียน</span><span className="mt-0.5 block text-xs text-muted-foreground">ต้องระบุวันที่เริ่ม จึงจะแสดงในปฏิทินได้</span></span>
      </label>
      <SubmitButton className="w-full sm:w-fit lg:col-span-2" pendingText="กำลังบันทึก...">{item ? "บันทึกการแก้ไข" : "เพิ่มงาน"}</SubmitButton>
    </InlineActionForm>
  );
}
