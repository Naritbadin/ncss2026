"use client";

import { useActionState, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, ClipboardCheck, Filter, Save, Search, UsersRound } from "lucide-react";

import { saveHomeroomAttendanceAction, type ActionResult } from "@/actions/attendance";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { MobileActionBar } from "@/components/ui/mobile-action-bar";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  STUDENT_ATTENDANCE_STATUSES,
  studentAttendanceWorkflowStep,
  submitStudentAttendanceDraft,
  summarizeStudentAttendanceDraft,
  type StudentAttendanceStatus,
} from "@/lib/student-attendance-draft";
import { cn } from "@/lib/utils";

const statuses = STUDENT_ATTENDANCE_STATUSES;
const mobileStatusLabels: Record<AttendanceStatus, string> = {
  "มาเรียน": "มา",
  "กิจกรรม": "กิจกรรม",
  "ขออนุญาตเข้าสาย": "ขอเข้าสาย",
  "สาย": "สาย",
  "ลาป่วย": "ป่วย",
  "ลากิจ": "กิจ",
  "ขาด": "ขาด",
};
type AttendanceStatus = StudentAttendanceStatus;
type StatusFilter = "all" | AttendanceStatus;

export type HomeroomStudent = {
  attendance_note: string | null;
  attendance_status: AttendanceStatus;
  firstname: string;
  id: number;
  lastname: string;
  prefix: string;
  student_code: string;
  student_number: number | null;
};

const initialState: ActionResult = { ok: false, message: "" };

function ActionFeedback({ state }: { state: ActionResult }) {
  if (!state.message) return null;

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-md border px-4 py-3 text-sm",
        state.ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-red-200 bg-red-50 text-red-800",
      )}
      role="status"
    >
      {state.ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /> : <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />}
      <p>{state.message}</p>
    </div>
  );
}

export function HomeroomAttendanceForm({
  attendanceDate,
  classroomId,
  disabled,
  editReasonRequired,
  holidayTitle,
  isHistorical,
  locked,
  students,
  submitted,
}: {
  attendanceDate: string;
  classroomId: number;
  disabled: boolean;
  editReasonRequired: boolean;
  holidayTitle?: string | null;
  isHistorical: boolean;
  locked: boolean;
  students: HomeroomStudent[];
  submitted: boolean;
}) {
  const [state, formAction] = useActionState(
    (_previousState: ActionResult, formData: FormData) => (
      submitStudentAttendanceDraft(formData, (draftFormData) => saveHomeroomAttendanceAction(initialState, draftFormData))
    ),
    initialState,
  );
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [studentStatuses, setStudentStatuses] = useState<Record<number, AttendanceStatus>>(() =>
    Object.fromEntries(students.map((student) => [student.id, student.attendance_status])),
  );
  const [studentNotes, setStudentNotes] = useState<Record<number, string>>(() =>
    Object.fromEntries(students.map((student) => [student.id, student.attendance_note ?? ""])),
  );

  const filteredStudents = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase("th-TH");

    return students.filter((student) => {
      const status = studentStatuses[student.id] ?? student.attendance_status;
      const fullName = `${student.prefix}${student.firstname} ${student.lastname}`;
      const haystack = `${fullName} ${student.student_code} ${student.student_number ?? ""}`.toLocaleLowerCase("th-TH");

      return (statusFilter === "all" || status === statusFilter) && (!keyword || haystack.includes(keyword));
    });
  }, [query, statusFilter, studentStatuses, students]);

  const draft = useMemo(() => {
    return summarizeStudentAttendanceDraft(
      students.map((student) => ({ id: student.id, initialStatus: student.attendance_status })),
      studentStatuses,
      studentNotes,
    );
  }, [studentNotes, studentStatuses, students]);
  const { attentionCount, changedCount, counts, incompleteCount, missingRequiredNoteCount } = draft;
  const filteredCount = filteredStudents.length;
  const allPresent = attentionCount === 0;
  const workflowStep = studentAttendanceWorkflowStep({
    canSubmit: draft.canSubmit,
    hasStudents: students.length > 0,
    submitted,
  });

  function setAllVisible(status: AttendanceStatus) {
    setStudentStatuses((current) => {
      const next = { ...current };
      for (const student of filteredStudents) {
        next[student.id] = status;
      }
      return next;
    });
    if (status !== "ขออนุญาตเข้าสาย") {
      setStudentNotes((current) => {
        const next = { ...current };
        for (const student of filteredStudents) {
          if ((studentStatuses[student.id] ?? student.attendance_status) === "ขออนุญาตเข้าสาย") {
            next[student.id] = "";
          }
        }
        return next;
      });
    }
  }

  function setStudentStatus(student: HomeroomStudent, status: AttendanceStatus) {
    const previous = studentStatuses[student.id] ?? student.attendance_status;
    setStudentStatuses((current) => ({ ...current, [student.id]: status }));
    if (previous === "ขออนุญาตเข้าสาย" && status !== "ขออนุญาตเข้าสาย") {
      setStudentNotes((current) => ({ ...current, [student.id]: "" }));
    }
  }

  return (
    <form action={formAction} className="space-y-5 pb-32 md:pb-0">
      <input name="classroomId" type="hidden" value={classroomId} />
      <input name="attendanceDate" type="hidden" value={attendanceDate} />
      {students.map((student) => (
        <span className="hidden" key={student.id}>
          <input name={`status:${student.id}`} type="hidden" value={studentStatuses[student.id] ?? student.attendance_status} />
          <input name={`note:${student.id}`} type="hidden" value={studentNotes[student.id] ?? ""} />
        </span>
      ))}

      <ActionFeedback state={state} />

      <ol className="hidden overflow-hidden rounded-xl border bg-card md:grid md:grid-cols-3" aria-label="ขั้นตอนการเช็คชื่อ">
        <WorkflowStep
          active={workflowStep === 1}
          done={students.length > 0}
          number="1"
          title="ตรวจรายชื่อ"
          description={`มีนักเรียน ${students.length} คน ค่าเริ่มต้นคือมาเรียน`}
        />
        <WorkflowStep
          active={workflowStep === 2}
          done={draft.canSubmit}
          number="2"
          title="เติมข้อมูลที่จำเป็น"
          description={draft.canSubmit
            ? allPresent
              ? "ไม่มีข้อมูลที่ต้องกรอกเพิ่ม"
              : `กรอกข้อมูลบังคับครบแล้ว มี ${attentionCount} คนให้ตรวจทาน`
            : `ยังขาดข้อมูลที่จำเป็น ${incompleteCount + missingRequiredNoteCount} คน`}
        />
        <WorkflowStep
          active={!disabled && workflowStep === 3}
          done={submitted}
          number="3"
          title="ตรวจทานและยืนยัน"
          description={submitted
            ? isHistorical ? "บันทึกของวันที่เลือกแล้ว ผู้ดูแลระบบแก้ไขได้พร้อมระบุเหตุผล" : "วันนี้บันทึกแล้ว แก้ไขได้ตามสิทธิ์ที่กำหนด"
            : "ตรวจตัวเลขด้านล่างแล้วกดยืนยัน"}
        />
      </ol>

      <div className="grid grid-cols-4 gap-2 md:hidden" aria-label="สรุปและกรองสถานะการมาเรียน">
        {statuses.map((status) => (
          <button
            aria-label={`กรองรายชื่อนักเรียนสถานะ${status}`}
            aria-pressed={statusFilter === status}
            className={cn(
              "flex min-h-16 flex-col items-center justify-center rounded-lg border bg-card px-1 py-2 text-center transition-colors hover:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              statusFilter === status && "border-brand bg-brand-soft text-brand-foreground",
            )}
            key={status}
            onClick={() => setStatusFilter(statusFilter === status ? "all" : status)}
            type="button"
          >
            <span className="text-lg font-semibold tabular-nums">{counts[status]}</span>
            <span className="text-xs font-medium">{mobileStatusLabels[status]}</span>
          </button>
        ))}
      </div>

      <div className="hidden gap-3 md:grid md:grid-cols-4 xl:grid-cols-7">
        {statuses.map((status) => (
          <button
            className={cn(
              "rounded-xl border bg-card p-4 text-left transition-colors hover:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              statusFilter === status && "border-ring bg-brand-soft",
            )}
            key={status}
            onClick={() => setStatusFilter(statusFilter === status ? "all" : status)}
            type="button"
          >
            <StatusBadge status={status} />
            <p className="mt-2 text-2xl font-semibold tabular-nums">{counts[status]}</p>
            <p className="mt-1 text-xs text-muted-foreground">{statusFilter === status ? "กำลังกรองสถานะนี้" : "คลิกเพื่อกรอง"}</p>
          </button>
        ))}
      </div>

      <Card className="overflow-visible">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>รายชื่อนักเรียน {students.length} คน</CardTitle>
              <CardDescription>
                ระบบตั้งค่าเริ่มต้นเป็นมาเรียนทั้งห้อง ครูแก้เฉพาะนักเรียนที่ร่วมกิจกรรม ขออนุญาตเข้าสาย สาย ลา หรือขาด แล้วกดยืนยันครั้งเดียว
              </CardDescription>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <Button className="w-full sm:w-auto" disabled={disabled || filteredStudents.length === 0} onClick={() => setAllVisible("มาเรียน")} type="button" variant="outline">
                ตั้ง {filteredCount} คนที่แสดงเป็นมา
              </Button>
              <Button className="w-full sm:w-auto" disabled={disabled || filteredStudents.length === 0} onClick={() => setAllVisible("ขาด")} type="button" variant="secondary">
                ตั้ง {filteredCount} คนที่แสดงเป็นขาด
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="z-10 grid gap-3 rounded-xl border bg-card/95 p-3 shadow-sm md:sticky md:top-[calc(var(--campus-header-height)+0.5rem)] md:grid-cols-[1fr_220px]">
            <label className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
              <Input
                aria-label="ค้นหานักเรียนจากชื่อ รหัส หรือเลขที่"
                className="pl-10"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="ค้นหาชื่อนักเรียน รหัส หรือเลขที่"
                value={query}
              />
            </label>
            <label className="relative hidden md:block">
              <Filter className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
              <Select
                aria-label="กรองรายชื่อตามสถานะการมาเรียน"
                className="pl-10"
                onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
                value={statusFilter}
              >
                <option value="all">แสดงทุกสถานะ</option>
                {statuses.map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </Select>
            </label>
          </div>

          <div className="flex flex-col gap-2 rounded-md border bg-muted/40 px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>
              แสดง {filteredCount} จาก {students.length} คน
              {statusFilter !== "all" ? ` · กรองสถานะ ${statusFilter}` : ""}
              {query ? " · มีคำค้นหา" : ""}
            </span>
            {(statusFilter !== "all" || query) ? (
              <Button onClick={() => { setQuery(""); setStatusFilter("all"); }} size="sm" type="button" variant="ghost">
                ล้างตัวกรอง
              </Button>
            ) : null}
          </div>

          {holidayTitle ? (
            <div className="rounded-md border bg-muted p-3 text-sm text-muted-foreground">
              วันที่เลือกเป็นวันหยุด: {holidayTitle}
            </div>
          ) : null}

          {locked ? (
            <div className="rounded-md border bg-muted p-3 text-sm text-muted-foreground">
              ปิดการแก้ไขสำหรับครูแล้ว หากต้องการแก้ไขให้แจ้งผู้ดูแลระบบ
            </div>
          ) : null}

          {filteredStudents.length ? (
            <>
              <div className="hidden overflow-hidden rounded-md border md:block">
                <Table scrollLabel="รายชื่อนักเรียนสำหรับเช็คชื่อ">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">เลขที่</TableHead>
                      <TableHead className="w-28">รหัส</TableHead>
                      <TableHead>ชื่อ-สกุล</TableHead>
                      <TableHead className="w-72">สถานะและรายละเอียด</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStudents.map((student) => (
                      <TableRow key={student.id}>
                        <TableCell>{student.student_number ?? "-"}</TableCell>
                        <TableCell>{student.student_code}</TableCell>
                        <TableCell className="font-medium">{student.prefix}{student.firstname} {student.lastname}</TableCell>
                        <TableCell className="space-y-2">
                          <Select
                            aria-label={`สถานะของ ${student.firstname}`}
                            disabled={disabled}
                            onChange={(event) => setStudentStatus(student, event.target.value as AttendanceStatus)}
                            value={studentStatuses[student.id] ?? student.attendance_status}
                          >
                            {statuses.map((status) => <option key={status}>{status}</option>)}
                          </Select>
                          {(studentStatuses[student.id] ?? student.attendance_status) === "ขออนุญาตเข้าสาย" ? (
                            <label className="block space-y-1 text-xs font-medium">
                              <span>เหตุผลที่ขออนุญาตเข้าสาย <span className="text-destructive" aria-hidden="true">*</span></span>
                              <Input
                                aria-label={`เหตุผลที่ ${student.firstname} ขออนุญาตเข้าสาย`}
                                disabled={disabled}
                                maxLength={255}
                                onChange={(event) => setStudentNotes((current) => ({ ...current, [student.id]: event.target.value }))}
                                placeholder="เช่น ผู้ปกครองพาไปทำฟัน เข้ามาเรียนคาบ 3"
                                required
                                value={studentNotes[student.id] ?? ""}
                              />
                              <span className="block font-normal text-muted-foreground">สถานะนี้นับเป็นมาเรียน และต้องระบุเหตุผลเพื่อให้ตรวจสอบย้อนหลังได้</span>
                            </label>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="divide-y overflow-hidden rounded-xl border md:hidden">
                {filteredStudents.map((student) => (
                  <article className="p-4 odd:bg-card even:bg-table-row-stripe" key={student.id}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-lg bg-muted px-2 text-sm font-semibold tabular-nums text-muted-foreground">
                          {student.student_number ?? "-"}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold leading-6">{student.prefix}{student.firstname} {student.lastname}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            รหัส {student.student_code}
                          </p>
                        </div>
                      </div>
                      <StatusBadge className="shrink-0" status={studentStatuses[student.id] ?? student.attendance_status} />
                    </div>
                    <div
                      aria-label={`เลือกสถานะการมาเรียนของ ${student.firstname} ${student.lastname}`}
                      className="mt-3 grid grid-cols-4 gap-1.5"
                      role="group"
                    >
                      {statuses.map((status) => {
                        const selected = (studentStatuses[student.id] ?? student.attendance_status) === status;
                        return (
                          <button
                            aria-label={`ตั้งสถานะของ ${student.firstname} เป็น${status}`}
                            aria-pressed={selected}
                            className={cn(
                              "min-h-11 rounded-md border px-1 py-2 text-xs font-medium transition-colors",
                              selected ? "border-brand bg-brand-soft text-brand-foreground" : "bg-white hover:bg-muted",
                              disabled && "cursor-not-allowed opacity-60",
                            )}
                            disabled={disabled}
                            key={status}
                            onClick={() => setStudentStatus(student, status)}
                            type="button"
                          >
                            {mobileStatusLabels[status]}
                          </button>
                        );
                      })}
                    </div>
                    {(studentStatuses[student.id] ?? student.attendance_status) === "ขออนุญาตเข้าสาย" ? (
                      <label className="mt-3 block space-y-1.5 text-sm font-medium">
                        <span>เหตุผลที่ขออนุญาตเข้าสาย <span className="text-destructive">*</span></span>
                        <Input
                          aria-label={`เหตุผลที่ ${student.firstname} ขออนุญาตเข้าสาย`}
                          disabled={disabled}
                          maxLength={255}
                          onChange={(event) => setStudentNotes((current) => ({ ...current, [student.id]: event.target.value }))}
                          placeholder="เช่น ผู้ปกครองพาไปทำฟัน เข้ามาเรียนคาบ 3"
                          required
                          value={studentNotes[student.id] ?? ""}
                        />
                        <span className="block text-xs font-normal text-muted-foreground">สถานะนี้นับเป็นมาเรียน และต้องระบุเหตุผลเพื่อให้ตรวจสอบย้อนหลังได้</span>
                      </label>
                    ) : null}
                  </article>
                ))}
              </div>
            </>
          ) : (
            <EmptyState
              icon={UsersRound}
              title="ไม่พบรายชื่อนักเรียนตามเงื่อนไข"
              description="ลองล้างคำค้นหาหรือเปลี่ยนตัวกรองสถานะ แล้วตรวจสอบอีกครั้ง"
              action={<Button onClick={() => { setQuery(""); setStatusFilter("all"); }} type="button" variant="outline">ล้างตัวกรอง</Button>}
            />
          )}

          {editReasonRequired ? (
            <label className="space-y-1.5 text-sm font-medium">
              <span>เหตุผลที่แก้ไข</span>
              <textarea
                className="min-h-24 w-full rounded-md border border-input bg-white px-3 py-2 text-base text-card-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/35 md:text-sm"
                name="editReason"
                placeholder="ระบุเหตุผลสำหรับ Audit log เช่น ครูแก้ไขตามใบลา หรือพบว่าบันทึกสถานะผิด"
                required
              />
            </label>
          ) : null}

          <section aria-live="polite" className={cn(
            "rounded-lg border p-4",
            incompleteCount > 0 || missingRequiredNoteCount > 0
              ? "border-red-200 bg-red-50/70"
              : allPresent
                ? "border-emerald-200 bg-emerald-50/70"
                : "border-amber-200 bg-amber-50/70",
          )}>
            <div className="flex items-start gap-3">
              {incompleteCount > 0 || missingRequiredNoteCount > 0 ? (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
              ) : allPresent ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              ) : (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              )}
              <div className="min-w-0 flex-1">
                <p className={cn("font-medium", incompleteCount > 0 || missingRequiredNoteCount > 0 ? "text-red-900" : allPresent ? "text-emerald-900" : "text-amber-900")}>
                  {incompleteCount > 0
                    ? `ยังส่งไม่ได้: นักเรียน ${incompleteCount} คนยังไม่มีสถานะ`
                    : missingRequiredNoteCount > 0
                      ? `ยังส่งไม่ได้: กรุณาระบุเหตุผลขออนุญาตเข้าสายอีก ${missingRequiredNoteCount} คน`
                    : allPresent
                      ? "พร้อมยืนยัน: ทุกคนมาเรียนหรือร่วมกิจกรรม"
                      : "ตรวจทานก่อนยืนยัน: มีนักเรียนที่ไม่ใช่สถานะมาเรียน"}
                </p>
                <p className={cn("mt-1 text-sm", incompleteCount > 0 || missingRequiredNoteCount > 0 ? "text-red-800" : allPresent ? "text-emerald-800" : "text-amber-800")}>
                  รวม {students.length} คน · มาเรียน {counts["มาเรียน"]} · กิจกรรม {counts["กิจกรรม"]} · ขอเข้าสาย {counts["ขออนุญาตเข้าสาย"]} · สาย {counts["สาย"]} · ลาป่วย {counts["ลาป่วย"]} · ลากิจ {counts["ลากิจ"]} · ขาด {counts["ขาด"]}
                </p>
                {changedCount > 0 ? (
                  <p className={cn("mt-1 text-sm font-medium", incompleteCount > 0 || missingRequiredNoteCount > 0 ? "text-red-800" : allPresent ? "text-emerald-800" : "text-amber-800")}>
                    เปลี่ยนจากข้อมูลเดิม {changedCount} คน
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          <MobileActionBar>
            <div className="mb-3 flex items-start justify-between gap-3 text-sm md:hidden">
              <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 text-muted-foreground">
                ครบ {students.length - incompleteCount}/{students.length} · มา {counts["มาเรียน"]} · กิจกรรม {counts["กิจกรรม"]} · ขอสาย {counts["ขออนุญาตเข้าสาย"]} · สาย {counts["สาย"]} · ลา {counts["ลาป่วย"] + counts["ลากิจ"]} · ขาด {counts["ขาด"]}
              </span>
              {changedCount > 0 ? <span className="shrink-0 font-medium text-foreground">แก้ {changedCount}</span> : null}
            </div>
            <ConfirmSubmitButton
              className="w-full md:w-auto"
              confirmMessage={`ยืนยันบันทึกรอบเช็คชื่อหรือไม่? นักเรียน ${students.length} คน: มาเรียน ${counts["มาเรียน"]}, กิจกรรม ${counts["กิจกรรม"]}, ขออนุญาตเข้าสาย ${counts["ขออนุญาตเข้าสาย"]}, สาย ${counts["สาย"]}, ลาป่วย ${counts["ลาป่วย"]}, ลากิจ ${counts["ลากิจ"]}, ขาด ${counts["ขาด"]}`}
              disabled={disabled || !draft.canSubmit}
              pendingText="กำลังบันทึก"
              size="lg"
            >
              <Save className="h-5 w-5" />
              {submitted
                ? isHistorical ? "บันทึกการแก้ไขย้อนหลัง" : "บันทึกการแก้ไขวันนี้"
                : isHistorical ? "บันทึกการเช็คชื่อย้อนหลัง" : "บันทึกการเช็คชื่อวันนี้"}
            </ConfirmSubmitButton>
          </MobileActionBar>
        </CardContent>
      </Card>
    </form>
  );
}

function WorkflowStep({
  active,
  description,
  done,
  number,
  title,
}: {
  active?: boolean;
  description: string;
  done?: boolean;
  number: string;
  title: string;
}) {
  return (
    <li className={cn(
      "border-b p-4 last:border-b-0 md:border-b-0 md:border-r md:last:border-r-0",
      active && "bg-brand-soft/50",
    )} aria-current={active ? "step" : undefined}>
      <div className="flex items-start gap-3">
        <span className={cn(
          "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
          done ? "bg-emerald-50 text-emerald-700" : active ? "bg-brand-soft text-brand-foreground" : "bg-muted text-muted-foreground",
        )}>
          {done ? <CheckCircle2 className="h-4 w-4" /> : number}
        </span>
        <div>
          <p className="font-medium">{title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
    </li>
  );
}
