"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

import { updateStudentAttendanceRecordAdminAction, updateTeacherAttendanceAdminAction, type ActionResult } from "@/actions/attendance";
import { resetClassAttendanceAction, resetTeacherAttendanceAction } from "@/actions/attendance-reset";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

const initialState: ActionResult = { ok: false, message: "" };

function InlineFeedback({ state }: { state: ActionResult }) {
  if (!state.message) return null;

  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-md border px-3 py-2 text-sm",
        state.ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-red-200 bg-red-50 text-red-800",
      )}
      role="status"
    >
      {state.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
      <p>{state.message}</p>
    </div>
  );
}

export function StaffAttendanceEditActionForm({
  attendanceDate,
  attendanceId,
  className,
  stacked = false,
  status,
  teacherId,
  timeIn,
  timeOut,
}: {
  attendanceDate: string;
  attendanceId: number | null;
  className?: string;
  stacked?: boolean;
  status: string;
  teacherId: number;
  timeIn: string | null;
  timeOut: string | null;
}) {
  const [state, action] = useActionState(updateTeacherAttendanceAdminAction, initialState);

  return (
    <form action={action} className={cn("space-y-2", className)}>
      <div className={stacked ? "grid gap-2" : "grid min-w-[520px] grid-cols-[110px_110px_150px_1fr_auto] gap-2"}>
        <input name="attendanceId" type="hidden" value={attendanceId ?? ""} />
        <input name="teacherId" type="hidden" value={teacherId} />
        <input name="attendanceDate" type="hidden" value={attendanceDate} />
        <Input aria-label="เวลาเข้า" defaultValue={timeIn?.slice(0, 5) ?? ""} name="timeIn" type="time" />
        <Input aria-label="เวลาออก" defaultValue={timeOut?.slice(0, 5) ?? ""} name="timeOut" type="time" />
        <Select aria-label="สถานะการมาปฏิบัติงาน" name="status" defaultValue={status === "ยังไม่ลงเวลา" ? "ขาด" : status}>
          <option>มาปฏิบัติงาน</option>
          <option>สาย</option>
          <option>ลากิจ</option>
          <option>ลาป่วย</option>
          <option>ไปราชการ</option>
          <option>ขาด</option>
        </Select>
        <Input aria-label="เหตุผลที่แก้ไขเวลาปฏิบัติงาน" name="reason" required placeholder="เหตุผลที่แก้ไข" />
        <SubmitButton pendingText="..." size="sm">บันทึก</SubmitButton>
      </div>
      <InlineFeedback state={state} />
    </form>
  );
}

export function StaffAttendanceResetActionForm({
  attendanceId,
  className,
  stacked = false,
}: {
  attendanceId: number;
  className?: string;
  stacked?: boolean;
}) {
  const [state, action] = useActionState(resetTeacherAttendanceAction, initialState);

  return (
    <form
      action={action}
      className={cn("space-y-2", className)}
      onSubmit={(event) => {
        if (!window.confirm("ยืนยันล้างรายการลงเวลาของบุคลากรคนนี้ใช่ไหม? ระบบจะลบข้อมูลจริงและบันทึก Audit Log")) {
          event.preventDefault();
        }
      }}
    >
      <div className={stacked ? "grid gap-2" : "grid grid-cols-[1fr_auto] gap-2"}>
        <input name="attendanceId" type="hidden" value={attendanceId} />
        <Input aria-label="เหตุผลที่ต้องล้างรายการลงเวลา" name="reason" required placeholder="เหตุผลที่ต้องล้างรายการ" />
        <SubmitButton pendingText="กำลังล้าง" size="sm" variant="destructive">ล้างรายการ</SubmitButton>
      </div>
      <InlineFeedback state={state} />
    </form>
  );
}

export function ClassAttendanceResetActionForm({
  classroomId,
  date,
}: {
  classroomId: number;
  date: string;
}) {
  const [state, action] = useActionState(resetClassAttendanceAction, initialState);

  return (
    <form
      action={action}
      className="space-y-2"
      onSubmit={(event) => {
        if (!window.confirm("ยืนยันล้างข้อมูลการเช็คชื่อห้องนี้ใช่ไหม? ระบบจะลบข้อมูลจริงและบันทึก Audit Log")) {
          event.preventDefault();
        }
      }}
    >
      <div className="flex flex-col gap-3 sm:flex-row">
        <input name="classroomId" type="hidden" value={classroomId} />
        <input name="date" type="hidden" value={date} />
        <Input aria-label="เหตุผลที่ต้องล้างข้อมูลเช็คชื่อทั้งห้อง" name="reason" required placeholder="เหตุผลที่ต้องล้างข้อมูลทั้งหมด" />
        <SubmitButton pendingText="กำลังล้าง" variant="destructive">ล้างการเช็คชื่อ</SubmitButton>
      </div>
      <InlineFeedback state={state} />
    </form>
  );
}

export function StudentAttendanceEditActionForm({
  className,
  note,
  recordId,
  stacked = false,
  status,
}: {
  className?: string;
  note?: string | null;
  recordId: number;
  stacked?: boolean;
  status: string;
}) {
  const [state, action] = useActionState(updateStudentAttendanceRecordAdminAction, initialState);

  return (
    <form action={action} className={cn("space-y-2", className)}>
      <div className={stacked ? "grid gap-2" : "grid min-w-[480px] grid-cols-[130px_1fr_1fr_auto] gap-2"}>
        <input name="recordId" type="hidden" value={recordId} />
        <Select aria-label="สถานะการมาเรียน" name="status" defaultValue={status}>
          <option>มาเรียน</option>
          <option>สาย</option>
          <option>ลาป่วย</option>
          <option>ลากิจ</option>
          <option>ขาด</option>
        </Select>
        <Input aria-label="หมายเหตุการมาเรียน" name="note" defaultValue={note ?? ""} placeholder="หมายเหตุ" />
        <Input aria-label="เหตุผลที่แก้ไขการมาเรียน" name="reason" required placeholder="เหตุผลที่แก้ไข" />
        <SubmitButton pendingText="..." size="sm">บันทึก</SubmitButton>
      </div>
      <InlineFeedback state={state} />
    </form>
  );
}
