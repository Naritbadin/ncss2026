"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { changeStudentPrefixesResult } from "@/actions/student-roster-admin";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { Input } from "@/components/ui/input";

export type PrefixCandidate = {
  id: number;
  studentCode: string;
  name: string;
  birthDate: string;
  classroomName: string;
  currentPrefix: string;
  nextPrefix: string;
};

function thaiDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${Number(year) + 543}`;
}

export function StudentPrefixManager({ students }: { students: PrefixCandidate[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<number[]>([]);
  const [result, action] = useActionState(changeStudentPrefixesResult, { ok: false, message: "" });
  useEffect(() => { if (result.ok) router.refresh(); }, [result, router]);
  useEffect(() => { setSelected([]); }, [students]);

  return <form action={action} className="space-y-5">
    <input name="studentIds" type="hidden" value={JSON.stringify(selected)} />
    <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
      <input checked={students.length > 0 && selected.length === students.length} className="h-5 w-5 accent-brand"
        onChange={(event) => setSelected(event.target.checked ? students.map((student) => student.id) : [])} type="checkbox" />
      เลือกทั้งหมด ({students.length} คน)
    </label>
    <div className="space-y-2">
      {students.map((student) => <label key={student.id} className="flex min-h-16 cursor-pointer flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 hover:bg-accent sm:flex-nowrap">
        <input checked={selected.includes(student.id)} className="h-5 w-5 shrink-0 accent-brand" onChange={(event) => setSelected((current) =>
          event.target.checked ? [...current, student.id] : current.filter((id) => id !== student.id))} type="checkbox" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{student.name}</span>
          <span className="block text-xs text-muted-foreground">{student.classroomName} · รหัส {student.studentCode} · เกิด {thaiDate(student.birthDate)}</span>
        </span>
        <span className="ml-8 w-full text-sm tabular-nums sm:ml-0 sm:w-auto sm:shrink-0 sm:text-right">{student.currentPrefix} → <strong>{student.nextPrefix}</strong></span>
      </label>)}
    </div>
    <label className="block space-y-2 text-sm font-medium">
      <span>เหตุผลในการเปลี่ยนคำนำหน้า</span>
      <Input maxLength={255} name="reason" placeholder="เช่น อายุครบ 15 ปี ตรวจสอบวันเกิดแล้ว" required />
    </label>
    {result.message ? <p aria-live="polite" className={result.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"}>{result.message}</p> : null}
    <ConfirmSubmitButton confirmMessage={`ยืนยันเปลี่ยนคำนำหน้า ${selected.length} คน?`} disabled={!selected.length}
      className={selected.length ? "bg-primary text-primary-foreground" : "border-muted bg-muted text-muted-foreground shadow-none"}
      pendingText="กำลังบันทึกคำนำหน้า">ยืนยัน {selected.length} คน</ConfirmSubmitButton>
    <p className="text-xs text-muted-foreground">หากชื่อ วันเกิด หรือคำนำหน้าไม่ถูกต้อง ให้แก้ข้อมูลรายคนใน <Link className="underline" href="/admin/people?type=students">ทะเบียนนักเรียน</Link> ก่อน</p>
  </form>;
}
