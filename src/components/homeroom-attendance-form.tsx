"use client";

import { useActionState, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Filter, Save, Search, UsersRound } from "lucide-react";

import { saveHomeroomAttendanceAction, type ActionResult } from "@/actions/attendance";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const statuses = ["มาเรียน", "สาย", "ลาป่วย", "ลากิจ", "ขาด"] as const;
type AttendanceStatus = (typeof statuses)[number];
type StatusFilter = "all" | AttendanceStatus;

export type HomeroomStudent = {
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
  locked,
  students,
  submitted,
}: {
  attendanceDate: string;
  classroomId: number;
  disabled: boolean;
  editReasonRequired: boolean;
  holidayTitle?: string | null;
  locked: boolean;
  students: HomeroomStudent[];
  submitted: boolean;
}) {
  const [state, formAction] = useActionState(saveHomeroomAttendanceAction, initialState);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [studentStatuses, setStudentStatuses] = useState<Record<number, AttendanceStatus>>(() =>
    Object.fromEntries(students.map((student) => [student.id, student.attendance_status])),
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

  const counts = useMemo(() => {
    return Object.fromEntries(
      statuses.map((status) => [
        status,
        students.filter((student) => (studentStatuses[student.id] ?? student.attendance_status) === status).length,
      ]),
    ) as Record<AttendanceStatus, number>;
  }, [studentStatuses, students]);

  function setAllVisible(status: AttendanceStatus) {
    setStudentStatuses((current) => {
      const next = { ...current };
      for (const student of filteredStudents) {
        next[student.id] = status;
      }
      return next;
    });
  }

  return (
    <form action={formAction} className="space-y-5">
      <input name="classroomId" type="hidden" value={classroomId} />
      <input name="attendanceDate" type="hidden" value={attendanceDate} />
      {students.map((student) => (
        <input
          key={student.id}
          name={`status:${student.id}`}
          type="hidden"
          value={studentStatuses[student.id] ?? student.attendance_status}
        />
      ))}

      <ActionFeedback state={state} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {statuses.map((status) => (
          <button
            className={cn(
              "rounded-lg border bg-white p-4 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              statusFilter === status && "border-ring bg-brand-soft",
            )}
            key={status}
            onClick={() => setStatusFilter(statusFilter === status ? "all" : status)}
            type="button"
          >
            <StatusBadge status={status} />
            <p className="mt-2 text-2xl font-semibold tabular-nums">{counts[status]}</p>
          </button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>รายชื่อนักเรียน {students.length} คน</CardTitle>
              <CardDescription>
                ค่าเริ่มต้นคือมาเรียน ค้นหาเฉพาะคนที่ต้องแก้ หรือกรองสถานะเพื่อเช็คซ้ำก่อนยืนยัน
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button disabled={disabled || filteredStudents.length === 0} onClick={() => setAllVisible("มาเรียน")} type="button" variant="outline">
                ตั้งเป็นมาเรียน
              </Button>
              <Button disabled={disabled || filteredStudents.length === 0} onClick={() => setAllVisible("ขาด")} type="button" variant="outline">
                ตั้งรายการที่เห็นเป็นขาด
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 lg:grid-cols-[1fr_220px]">
            <label className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
              <Input
                className="pl-10"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="ค้นหาชื่อนักเรียน รหัส หรือเลขที่"
                value={query}
              />
            </label>
            <label className="relative">
              <Filter className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
              <Select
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
              <div className="hidden overflow-x-auto rounded-md border md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">เลขที่</TableHead>
                      <TableHead className="w-28">รหัส</TableHead>
                      <TableHead>ชื่อ-สกุล</TableHead>
                      <TableHead className="w-44">สถานะ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStudents.map((student) => (
                      <TableRow key={student.id}>
                        <TableCell>{student.student_number ?? "-"}</TableCell>
                        <TableCell>{student.student_code}</TableCell>
                        <TableCell className="font-medium">{student.prefix}{student.firstname} {student.lastname}</TableCell>
                        <TableCell>
                          <Select
                            aria-label={`สถานะของ ${student.firstname}`}
                            disabled={disabled}
                            onChange={(event) => setStudentStatuses((current) => ({ ...current, [student.id]: event.target.value as AttendanceStatus }))}
                            value={studentStatuses[student.id] ?? student.attendance_status}
                          >
                            {statuses.map((status) => <option key={status}>{status}</option>)}
                          </Select>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="grid gap-3 md:hidden">
                {filteredStudents.map((student) => (
                  <article className="rounded-md border bg-white p-4" key={student.id}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{student.prefix}{student.firstname} {student.lastname}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          เลขที่ {student.student_number ?? "-"} · {student.student_code}
                        </p>
                      </div>
                      <StatusBadge status={studentStatuses[student.id] ?? student.attendance_status} />
                    </div>
                    <Select
                      aria-label={`สถานะของ ${student.firstname}`}
                      className="mt-3"
                      disabled={disabled}
                      onChange={(event) => setStudentStatuses((current) => ({ ...current, [student.id]: event.target.value as AttendanceStatus }))}
                      value={studentStatuses[student.id] ?? student.attendance_status}
                    >
                      {statuses.map((status) => <option key={status}>{status}</option>)}
                    </Select>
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
              <Input name="editReason" required placeholder="ระบุเหตุผลสำหรับ Audit log" />
            </label>
          ) : null}

          <div className="sticky bottom-3 z-20 rounded-lg border bg-white p-3 shadow-sm md:static md:border-0 md:bg-transparent md:p-0 md:shadow-none">
            <SubmitButton
              className="w-full md:w-auto"
              disabled={disabled || students.length === 0}
              pendingText="กำลังบันทึก"
              size="lg"
            >
              <Save className="h-5 w-5" />
              {submitted ? "บันทึกการแก้ไข" : "ยืนยันการเช็คชื่อ"}
            </SubmitButton>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
