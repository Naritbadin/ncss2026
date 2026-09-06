import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { setWorkGroupMembers } from "@/actions/work-management";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { InlineActionForm } from "@/components/inline-action-form";
import { PageHeader } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

export const dynamic = "force-dynamic";
export default async function WorkGroupMembersPage({ searchParams }: { searchParams: Promise<{ groupId?: string }> }) {
  await requireRole(["admin"]);
  const [[groups], [people]] = await Promise.all([
    db.query<RowDataPacket[]>(`SELECT id,name_th,is_active FROM work_groups ORDER BY sort_order,id`),
    db.query<RowDataPacket[]>(`SELECT u.id,CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) name
      FROM users u INNER JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
      WHERE u.deleted_at IS NULL AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
        AND (u.role<>'trainee' OR (t.training_starts_on<=CURRENT_DATE() AND t.training_ends_on>=CURRENT_DATE()))
      ORDER BY u.firstname,u.lastname,u.id`),
  ]);
  const requested = Number((await searchParams).groupId);
  const group = groups.find((item) => Number(item.id) === requested) ?? groups[0];
  const [members] = group ? await db.execute<RowDataPacket[]>(`SELECT user_id FROM work_group_members WHERE work_group_id=?`, [group.id]) : [[]];
  const selected = new Set(members.map((row) => Number(row.user_id)));
  return <div className="space-y-6">
    <PageHeader title="สมาชิกกลุ่มงาน" description="สมาชิกเปิดดูงาน หนังสือเข้า และไฟล์แนบในกลุ่มได้ แต่ไม่มีสิทธิ์แก้ไขแทนผู้ดูแล" actions={<Button asChild variant="outline"><Link href="/work">กลับรายการงาน</Link></Button>} />
    <form className="flex flex-wrap items-end gap-3"><label className="min-w-64 flex-1 space-y-2"><span className="text-sm font-medium">เลือกกลุ่มงาน</span><Select name="groupId" defaultValue={group?.id}>{groups.map((item) => <option value={item.id} key={item.id}>{item.name_th}{item.is_active ? "" : " (ปิดใช้งาน)"}</option>)}</Select></label><Button type="submit">เปิดกลุ่มงาน</Button></form>
{group ? <InlineActionForm refreshOnSuccess key={group.id} action={setWorkGroupMembers} className="space-y-4 rounded-xl border bg-card p-5" successMessage="บันทึกสมาชิกกลุ่มงานแล้ว" errorMessage="บันทึกไม่สำเร็จ กรุณาตรวจว่าบุคลากรยังปฏิบัติงานและอยู่ในช่วงฝึกสอน">
      <input type="hidden" name="workGroupId" value={group.id} />
      <fieldset><legend className="font-semibold">{group.name_th}</legend><p className="mt-2 text-sm text-muted-foreground">เลือกได้หลายคน การเอาเครื่องหมายออกจะยกเลิกสิทธิ์จากกลุ่มนี้ แต่สิทธิ์จากการมอบหมายรายงานหรือหนังสือยังคงอยู่</p><div className="mt-4 grid gap-2 md:grid-cols-2">{people.map((person) => <label key={person.id} className="flex min-h-11 items-center gap-3 rounded-md border px-3 py-2"><input className="h-4 w-4 accent-primary" type="checkbox" name="assigneeIds" value={person.id} defaultChecked={selected.has(Number(person.id))} /><span>{person.name}</span></label>)}</div></fieldset>
      <SubmitButton pendingText="กำลังบันทึก...">บันทึกสมาชิก</SubmitButton>
    </InlineActionForm> : <p>ยังไม่มีกลุ่มงาน กรุณาเพิ่มจากข้อมูลกลางก่อน</p>}
  </div>;
}
