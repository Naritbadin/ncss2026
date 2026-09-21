"use client";

import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

import {
  recordTeacherEarlyCheckoutAdminAction,
  updateStudentAttendanceRecordAdminAction,
  updateTeacherAttendanceAdminAction,
  type ActionResult,
} from "@/actions/attendance";
import { resetClassAttendanceAction, resetTeacherAttendanceAction } from "@/actions/attendance-reset";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { TEACHER_ATTENDANCE_STATUSES } from "@/lib/attendance-status";
import { STUDENT_ATTENDANCE_STATUSES } from "@/lib/student-attendance";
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
    <form action={action} className={cn("space-y-3 rounded-md border bg-card p-3", className)}>
      <div className="space-y-3">
        <input name="attendanceId" type="hidden" value={attendanceId ?? ""} />
        <input name="teacherId" type="hidden" value={teacherId} />
        <input name="attendanceDate" type="hidden" value={attendanceDate} />
        <div>
          <p className="text-sm font-medium">แก้ไขรายการลงเวลา</p>
          <p className="text-xs text-muted-foreground">ตรวจเวลาและสถานะให้ถูกต้องก่อนบันทึก ระบบจะบันทึกเหตุผลไว้ใน Audit Log</p>
        </div>
        <div className={stacked ? "grid gap-3" : "grid gap-3 lg:grid-cols-[110px_110px_150px]"}>
          <label className="space-y-1.5 text-sm font-medium">
            <span>เวลาเข้า</span>
            <Input aria-label="เวลาเข้า" defaultValue={timeIn?.slice(0, 5) ?? ""} name="timeIn" type="time" />
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            <span>เวลาออก</span>
            <Input aria-label="เวลาออก" defaultValue={timeOut?.slice(0, 5) ?? ""} name="timeOut" type="time" />
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            <span>สถานะ</span>
            <Select aria-label="สถานะการมาปฏิบัติงาน" name="status" defaultValue={status === "ยังไม่ลงเวลา" ? "ขาด" : status}>
              {TEACHER_ATTENDANCE_STATUSES.map((item) => <option key={item}>{item}</option>)}
            </Select>
          </label>
        </div>
        <label className="block space-y-1.5 text-sm font-medium">
          <span>เหตุผลที่แก้ไข</span>
          <textarea
            aria-label="เหตุผลที่แก้ไขเวลาปฏิบัติงาน"
            className="min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-base text-card-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/35 md:text-sm"
            minLength={5}
            name="reason"
            placeholder="เช่น แก้ตามสมุดลงเวลา, ครูแจ้งลืมกดลงเวลา, หรือธุรการตรวจสอบแล้วพบว่าบันทึกผิด"
            required
          />
          <span className="block text-xs text-muted-foreground">ควรระบุที่มาของการแก้ไขให้ชัดเจน เพื่อให้ตรวจสอบย้อนหลังได้</span>
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
          <SubmitButton pendingText="กำลังบันทึกเวลา" size="sm">บันทึกการแก้ไข</SubmitButton>
        </div>
      </div>
      <InlineFeedback state={state} />
    </form>
  );
}

export function StaffEarlyCheckoutActionForm({ teacherId }: { teacherId: number }) {
  const [state, action] = useActionState(recordTeacherEarlyCheckoutAdminAction, initialState);

  return (
    <form action={action} className="space-y-3 rounded-md border border-warning/30 bg-warning-soft p-3">
      <input name="teacherId" type="hidden" value={teacherId} />
      <div>
        <p className="text-sm font-medium text-warning-foreground">ลงเวลากลับก่อนเวลาแทนบุคลากร</p>
        <p className="text-xs text-warning-foreground">ระบบจะใช้เวลาปัจจุบันและเก็บเหตุผลไว้ใน Audit Log โดยยังตรวจสอบรายการแยกได้ตามปกติ</p>
      </div>
      <label className="block space-y-1.5 text-sm font-medium text-warning-foreground">
        <span>เหตุผลที่กลับก่อนเวลา</span>
        <textarea
          aria-label="เหตุผลที่ลงเวลากลับก่อนเวลา"
          className="min-h-20 w-full rounded-md border border-warning/30 bg-card px-3 py-2 text-base text-card-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/35 md:text-sm"
          maxLength={255}
          name="reason"
          placeholder="เช่น ขออนุญาตกลับไปพบแพทย์"
          required
        />
      </label>
      <div className="flex justify-end">
        <SubmitButton pendingText="กำลังลงเวลากลับ" size="sm" variant="outline">บันทึกกลับก่อนเวลา</SubmitButton>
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
      className={cn("space-y-3 rounded-md border border-destructive/25 bg-destructive/5 p-3", !stacked && "min-w-[360px]", className)}
      onSubmit={(event) => {
        if (!window.confirm("ยืนยันล้างรายการลงเวลาของบุคลากรคนนี้ใช่ไหม? ระบบจะลบข้อมูลจริงและบันทึก Audit Log")) {
          event.preventDefault();
        }
      }}
    >
      <div className="space-y-3">
        <input name="attendanceId" type="hidden" value={attendanceId} />
        <div>
          <p className="text-sm font-medium text-destructive">ล้างรายการลงเวลานี้</p>
          <p className="text-xs text-destructive">ใช้เฉพาะกรณีบันทึกผิดและต้องการลบรายการจริง ระบบจะเก็บเหตุผลไว้ใน Audit Log</p>
        </div>
        <label className="block space-y-1.5 text-sm font-medium text-destructive">
          <span>เหตุผลที่ต้องล้างข้อมูล</span>
          <textarea
            aria-label="เหตุผลที่ต้องล้างรายการลงเวลา"
            className="min-h-24 w-full rounded-md border border-destructive/25 bg-card px-3 py-2 text-base text-card-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/35 md:text-sm"
            minLength={5}
            name="reason"
            placeholder="เช่น บันทึกผิดคน ต้องให้ลงเวลาใหม่ หรือรายการนี้เป็นข้อมูลทดสอบ"
            required
          />
        </label>
        <div className="flex justify-end">
          <SubmitButton pendingText="กำลังล้างรายการลงเวลา" size="sm" variant="destructive">ล้างเวลาของบุคลากรคนนี้</SubmitButton>
        </div>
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
        <Input aria-label="เหตุผลที่ต้องล้างข้อมูลเช็คชื่อทั้งห้อง" name="reason" required placeholder="เช่น ครูบันทึกผิดห้อง ต้องเช็คชื่อใหม่" />
        <SubmitButton pendingText="กำลังล้างการเช็คชื่อ" variant="destructive">ล้างการเช็คชื่อห้องนี้</SubmitButton>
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
  const [selectedStatus, setSelectedStatus] = useState(status);

  return (
    <form action={action} className={cn("space-y-3", className)}>
      <div className={stacked ? "grid gap-3" : "grid min-w-[680px] grid-cols-[150px_minmax(180px,1fr)_minmax(220px,1fr)_auto] items-end gap-3"}>
        <input name="recordId" type="hidden" value={recordId} />
        <label className="space-y-1.5 text-sm font-medium">
          <span>สถานะ</span>
          <Select
            name="status"
            onChange={(event) => setSelectedStatus(event.target.value)}
            value={selectedStatus}
          >
            {STUDENT_ATTENDANCE_STATUSES.map((item) => <option key={item}>{item}</option>)}
          </Select>
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          <span>หมายเหตุ {selectedStatus === "ขออนุญาตเข้าสาย" ? <span className="text-destructive">*</span> : <span className="font-normal text-muted-foreground">(ถ้ามี)</span>}</span>
          <Input
            name="note"
            defaultValue={note ?? ""}
            maxLength={255}
            placeholder={selectedStatus === "ขออนุญาตเข้าสาย" ? "จำเป็น เช่น ผู้ปกครองพาไปทำฟัน" : "เช่น ผู้ปกครองแจ้งลา"}
            required={selectedStatus === "ขออนุญาตเข้าสาย"}
          />
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          <span>เหตุผลที่แก้ไข <span className="text-destructive">*</span></span>
          <Input minLength={5} name="reason" required placeholder="เช่น แก้ตามใบลา หรือครูแจ้งแก้ไข" />
        </label>
        <SubmitButton pendingText="กำลังบันทึกสถานะ" size="sm">บันทึกสถานะ</SubmitButton>
      </div>
      {selectedStatus === "ขออนุญาตเข้าสาย" ? <p className="text-xs text-muted-foreground">สถานะนี้นับเป็นมาเรียน และต้องระบุหมายเหตุประกอบ</p> : null}
      <InlineFeedback state={state} />
    </form>
  );
}
