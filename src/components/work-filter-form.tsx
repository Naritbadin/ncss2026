import Link from "next/link";

import { Button } from "@/components/ui/button";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { ThaiDateInput } from "@/components/thai-date-input";
import type { StaffOption, WorkGroupOption } from "@/lib/work-management-data";
import type { WorkDirectoryFilters } from "@/lib/work-directory";

export function WorkFilterForm({ assignees, filters, resetHref, workGroups }: { assignees: StaffOption[]; filters: WorkDirectoryFilters; resetHref: string; workGroups: WorkGroupOption[] }) {
  return (
    <FilterToolbar>
      <form className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-[minmax(12rem,2fr)_repeat(6,minmax(7rem,1fr))_auto]">
        <FormField label="ค้นหา"><Input defaultValue={filters.q} name="q" placeholder="ชื่องาน เลขรับ เลขที่หนังสือ หรือชื่อผู้รับผิดชอบ" /></FormField>
        <FormField label="สถานะ"><Select defaultValue={filters.status} name="status"><option value="all">ทุกสถานะ</option><option value="in_progress">กำลังดำเนินการ</option><option value="completed">สำเร็จแล้ว</option></Select></FormField>
        <FormField label="กลุ่มงาน"><Select defaultValue={filters.groupId ?? ""} name="groupId"><option value="">ทุกกลุ่มงาน</option>{workGroups.map((group) => <option key={group.id} value={group.id}>{group.name}{group.is_active === 0 ? " (ปิดใช้)" : ""}</option>)}</Select></FormField>
        {assignees.length ? <FormField label="ผู้รับผิดชอบ"><Select defaultValue={filters.assigneeId ?? ""} name="assigneeId"><option value="">ทุกคน</option>{assignees.map((person) => <option key={person.id} value={person.id}>{person.label}</option>)}</Select></FormField> : null}
        <FormField hint="รูปแบบ วว/ดด/พ.ศ." label="ตั้งแต่"><ThaiDateInput defaultValue={filters.startDate} name="startDate" /></FormField>
        <FormField hint="รูปแบบ วว/ดด/พ.ศ." label="ถึง"><ThaiDateInput defaultValue={filters.endDate} name="endDate" /></FormField>
        <FormField label="ปี (พ.ศ.)"><Input defaultValue={filters.year ?? ""} inputMode="numeric" max="3000" min="2400" name="year" type="number" /></FormField>
        <div className="flex items-end gap-2"><SubmitButton pendingText="กำลังค้นหา...">ค้นหา</SubmitButton><Button asChild variant="ghost"><Link href={resetHref}>ล้าง</Link></Button></div>
      </form>
    </FilterToolbar>
  );
}
