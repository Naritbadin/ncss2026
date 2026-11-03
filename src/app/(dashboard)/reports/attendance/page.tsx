import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { CalendarRange, CalendarDays, ChevronRight, Settings2, Users } from "lucide-react";

import { ClassAttendanceResetActionForm } from "@/components/admin-attendance-forms";
import { AttendanceSchoolOverview } from "@/components/attendance-school-overview";
import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { PdfExportButton } from "@/components/pdf-export-button";
import { ReportHeader } from "@/components/report-header";
import { Button } from "@/components/ui/button";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { Input } from "@/components/ui/input";
import { MetricStrip } from "@/components/ui/metric-strip";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { nextCalendarDate } from "@/lib/calendar-event";
import { studentAttendanceReportQuery } from "@/lib/student-attendance-report-query";
import { normalizeAttendanceRoomFocus } from "@/lib/attendance-dashboard";
import {
  attendancePercentage,
  countExpectedSchoolDays,
  formatAttendancePercentage,
  monthlyAttendanceSummary,
  monthlyRecordedResultsDetail,
} from "@/lib/monthly-student-attendance";
import { clampPage, pageOffset } from "@/lib/pagination";
import { bangkokNow, formatThaiDate, monthRange, normalizeDateInput, normalizeMonthInput } from "@/lib/school-time";
import { hasTeacherPermissions } from "@/lib/staff-role";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

type ClassroomRow = RowDataPacket & { academic_year_id: number; id: number; name: string };
type OverviewRow = RowDataPacket & { id:number;name:string;class_level:string;room:number;student_count:number;session_id:number|null;present_count:number;authorized_late_count:number;late_count:number;leave_count:number;absent_count:number };
type CheckedDaysRow = RowDataPacket & { checked_days: number };
type TermRangeRow = RowDataPacket & { ends_on: string; starts_on: string };
type CalendarDayRow = RowDataPacket & { calendar_date: string; day_type: "holiday" | "school_day" };
type PersonRow = RowDataPacket & {
  id: number; classroom_id: number; student_number: number | null; student_code: string; fullname: string;
  status: string | null; note: string | null; present_count: number; activity_count: number; authorized_late_count: number; late_count: number; leave_count: number; absent_count: number; total_count: number;
};
type Props = { searchParams?: Promise<{ classroomId?: string; date?: string; focus?: string; mode?: string; month?: string; page?: string; view?: string }> };

const PAGE_SIZE = 25;

function AttendancePersonMobileList({
  classroomId,
  month,
  people,
  view,
}: {
  classroomId: number;
  month: string;
  people: PersonRow[];
  view: "daily" | "monthly";
}) {
  if (!people.length) {
    return (
      <div className="rounded-md border bg-muted px-4 py-8 text-center text-sm text-muted-foreground md:hidden">
        ไม่พบรายชื่อนักเรียนตามเงื่อนไขนี้
      </div>
    );
  }

  return (
    <div className="divide-y overflow-hidden rounded-md border bg-card md:hidden">
      {people.map((person) => {
        const attended = Number(person.present_count) + Number(person.activity_count) + Number(person.authorized_late_count) + Number(person.late_count);
        const total = Number(person.total_count);
        const attendanceRate = total ? `${Math.round((attended / total) * 100)}%` : "-";

        return (
          <Link
            aria-label={`เปิดประวัติการมาเรียนของ ${person.fullname}`}
            className="group block px-4 py-4 odd:bg-card even:bg-table-row-stripe hover:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            href={`/reports/attendance/students/${person.id}?classroomId=${classroomId}&month=${month}`}
            key={person.id}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold group-hover:underline">{person.fullname}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  เลขที่ {person.student_number ?? "-"} · {person.student_code}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {view === "daily" ? <StatusBadge status={person.status ?? "ยังไม่ยืนยัน"} /> : <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-800">มาเรียน {attendanceRate}</span>}
                <ChevronRight aria-hidden="true" className="h-4 w-4 text-brand transition-transform group-hover:translate-x-0.5" />
              </div>
            </div>

            {view === "monthly" ? (
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-muted/55 p-3 text-sm sm:grid-cols-3">
                <MobileAttendanceMetric label="มาเรียน" tone="success" value={person.present_count} />
                <MobileAttendanceMetric label="กิจกรรม" tone="info" value={person.activity_count} />
                <MobileAttendanceMetric label="ขอเข้าสาย" tone="info" value={person.authorized_late_count} />
                <MobileAttendanceMetric label="สาย" tone="warning" value={person.late_count} />
                <MobileAttendanceMetric label="ลา" tone="info" value={person.leave_count} />
                <MobileAttendanceMetric label="ขาด" tone="danger" value={person.absent_count} />
              </dl>
            ) : null}
            {view === "daily" && person.note ? <p className="mt-3 text-sm text-muted-foreground">หมายเหตุ: {person.note}</p> : null}
          </Link>
        );
      })}
    </div>
  );
}

function MobileAttendanceMetric({ label, tone, value }: { label: string; tone: AttendanceNumberTone; value: number }) {
  const numericValue = Number(value);
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("font-semibold tabular-nums", attendanceNumberTone(tone, numericValue))}>{numericValue} วัน</dd>
    </div>
  );
}

type AttendanceNumberTone = "danger" | "info" | "neutral" | "success" | "warning";

function attendanceNumberTone(tone: AttendanceNumberTone, value: number) {
  if (!value) return "text-muted-foreground";
  return {
    danger: "text-rose-800",
    info: "text-sky-900",
    neutral: "text-foreground",
    success: "text-emerald-800",
    warning: "text-amber-900",
  }[tone];
}

function AttendanceNumberCell({ tone, value }: { tone: AttendanceNumberTone; value: number }) {
  const numericValue = Number(value);
  return (
    <TableCell className={cn("whitespace-nowrap text-right font-medium tabular-nums", attendanceNumberTone(tone, numericValue))}>
      {numericValue.toLocaleString("th-TH")}
    </TableCell>
  );
}

function AttendancePersonDesktopTable({
  classroomId,
  month,
  people,
  view,
}: {
  classroomId: number;
  month: string;
  people: PersonRow[];
  view: "daily" | "monthly";
}) {
  const columnCount = view === "daily" ? 3 : 8;

  return (
    <div className="hidden md:block">
      <Table
        className={view === "monthly" ? "min-w-[1020px]" : "min-w-[720px]"}
        containerClassName="border"
        scrollLabel="ตารางประวัติการมาเรียนรายบุคคล"
      >
        <caption className="sr-only">
          {view === "monthly" ? "สรุปการมาเรียนรายเดือนแยกตามนักเรียน" : "สถานะการมาเรียนรายวันแยกตามนักเรียน"}
        </caption>
        <TableHeader>
          {view === "daily" ? (
            <TableRow>
              <TableHead className="sticky left-0 z-20 min-w-60 bg-table-header">นักเรียน</TableHead>
              <TableHead className="w-44">สถานะ</TableHead>
              <TableHead className="min-w-64">หมายเหตุ</TableHead>
            </TableRow>
          ) : (
            <>
              <TableRow>
                <TableHead className="sticky left-0 z-20 min-w-60 bg-table-header" rowSpan={2}>นักเรียน</TableHead>
                <TableHead className="border-l text-center text-foreground" colSpan={6} scope="colgroup">ผลรายเดือน (วัน)</TableHead>
                <TableHead className="w-32 text-right" rowSpan={2}>อัตรามาเรียน</TableHead>
              </TableRow>
              <TableRow>
                <TableHead className="w-28 text-right text-emerald-800">มาเรียน</TableHead>
                <TableHead className="w-24 text-right text-cyan-900">กิจกรรม</TableHead>
                <TableHead className="w-28 text-right text-sky-900">ขอเข้าสาย</TableHead>
                <TableHead className="w-24 text-right text-amber-900">สาย</TableHead>
                <TableHead className="w-24 text-right text-sky-900">ลา</TableHead>
                <TableHead className="w-24 text-right text-rose-800">ขาด</TableHead>
              </TableRow>
            </>
          )}
        </TableHeader>
        <TableBody>
          {people.length ? people.map((person) => {
            const attended = Number(person.present_count) + Number(person.activity_count) + Number(person.authorized_late_count) + Number(person.late_count);
            const attendanceRate = formatAttendancePercentage(attendancePercentage(attended, Number(person.total_count)));
            return (
              <TableRow className="group" key={person.id}>
                <TableCell className="sticky left-0 z-[5] min-w-60 bg-inherit">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 min-w-8 items-center justify-center rounded-md bg-muted px-2 text-xs font-semibold tabular-nums text-muted-foreground">
                      {person.student_number ?? "-"}
                    </span>
                    <div className="min-w-0">
                      <Link className="inline-flex min-h-11 items-center font-medium hover:underline" href={`/reports/attendance/students/${person.id}?classroomId=${classroomId}&month=${month}`}>
                        {person.fullname}
                      </Link>
                      <p className="text-xs text-muted-foreground">{person.student_code}</p>
                    </div>
                  </div>
                </TableCell>
                {view === "daily" ? (
                  <>
                    <TableCell><StatusBadge status={person.status ?? "ยังไม่ยืนยัน"} /></TableCell>
                    <TableCell className="max-w-md whitespace-normal break-words text-muted-foreground">{person.note ?? "-"}</TableCell>
                  </>
                ) : (
                  <>
                    <AttendanceNumberCell tone="success" value={person.present_count} />
                    <AttendanceNumberCell tone="info" value={person.activity_count} />
                    <AttendanceNumberCell tone="info" value={person.authorized_late_count} />
                    <AttendanceNumberCell tone="warning" value={person.late_count} />
                    <AttendanceNumberCell tone="info" value={person.leave_count} />
                    <AttendanceNumberCell tone="danger" value={person.absent_count} />
                    <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">{attendanceRate}</TableCell>
                  </>
                )}
              </TableRow>
            );
          }) : (
            <TableRow>
              <TableCell className="h-24 text-center text-muted-foreground" colSpan={columnCount}>ไม่พบรายชื่อนักเรียนตามเงื่อนไขนี้</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export default async function AttendanceReportPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const params = await searchParams;
  const requestedPage = pageParam(params?.page);
  const today = bangkokNow().date;
  const view = params?.view === "monthly" ? "monthly" : "daily";
  const focus = normalizeAttendanceRoomFocus(params?.focus);
  const manageMode = user.role === "admin" && params?.mode === "manage";
  const date = normalizeDateInput(params?.date) ?? today;
  const month = normalizeMonthInput(params?.month) ?? today.slice(0, 7);
  const selectedMonthRange = monthRange(month)!;
  const reportRange = view === "daily" ? { start: date, end: nextCalendarDate(date) } : selectedMonthRange;
  const [classrooms] = await db.execute<ClassroomRow[]>(
    hasTeacherPermissions(user.role)
      ? `SELECT c.id,c.name,c.academic_year_id FROM classrooms c INNER JOIN classroom_advisors ca ON ca.classroom_id=c.id
         INNER JOIN academic_years ay ON ay.id=c.academic_year_id
         WHERE ca.teacher_user_id=:userId AND ay.starts_on<:monthEnd AND ay.ends_on>=:monthStart
         ORDER BY c.class_level,c.room`
      : `SELECT c.id,c.name,c.academic_year_id FROM classrooms c INNER JOIN academic_years ay ON ay.id=c.academic_year_id
         WHERE ay.starts_on<:monthEnd AND ay.ends_on>=:monthStart
         ORDER BY c.class_level,c.room`,
    hasTeacherPermissions(user.role)
      ? { monthEnd: reportRange.end, monthStart: reportRange.start, userId: user.id }
      : { monthEnd: reportRange.end, monthStart: reportRange.start },
  );
  const requestedId = Number(params?.classroomId);
  const classroom = classrooms.find((item) => item.id === requestedId) ?? classrooms[0];
  const classroomId = classroom?.id ?? 0;
  const academicYearId = Number(classroom?.academic_year_id ?? 0);
  const schoolDailyView = !hasTeacherPermissions(user.role) && view === "daily";
  const [reportPeople] = classroomId || schoolDailyView
    ? await db.execute<PersonRow[]>(studentAttendanceReportQuery(view, hasTeacherPermissions(user.role)), {
        classroomId: schoolDailyView ? null : classroomId,
        teacherUserId: user.id, rangeStart: reportRange.start, rangeEnd: reportRange.end,
      })
    : [[] as PersonRow[], []];
  const people = reportPeople.filter((person) => Number(person.classroom_id) === classroomId);
  const [overview] = schoolDailyView
    ? await db.execute<OverviewRow[]>(`SELECT c.id,c.name,c.class_level,c.room,sas.id session_id,
         0 student_count,0 present_count,0 authorized_late_count,0 late_count,0 leave_count,0 absent_count
       FROM classrooms c INNER JOIN academic_years ay ON ay.id=c.academic_year_id
         AND ay.starts_on<=:date AND ay.ends_on>=:date
       LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=c.id AND sas.academic_year_id=ay.id
         AND sas.attendance_date=:date AND sas.status IN ('submitted','locked')
       ORDER BY c.class_level,c.room`, { date })
    : [[] as OverviewRow[], []];
  const overviewById = new Map(overview.map((room) => [Number(room.id), room]));
  for (const person of reportPeople) {
    const room = overviewById.get(Number(person.classroom_id));
    if (!room) continue;
    room.student_count++;
    if (person.status === "มาเรียน" || person.status === "กิจกรรม") room.present_count++;
    else if (person.status === "ขออนุญาตเข้าสาย") room.authorized_late_count++;
    else if (person.status === "สาย") room.late_count++;
    else if (person.status === "ลากิจ" || person.status === "ลาป่วย") room.leave_count++;
    else if (person.status === "ขาด") room.absent_count++;
  }
  const counts: Record<string, number> = {};
  for (const person of people) {
    if (view === "daily") {
      if (person.status) counts[person.status] = (counts[person.status] ?? 0) + 1;
    } else {
      for (const [status, count] of [
        ["มาเรียน", person.present_count], ["กิจกรรม", person.activity_count],
        ["ขออนุญาตเข้าสาย", person.authorized_late_count], ["สาย", person.late_count],
        ["ลากิจ", person.leave_count], ["ขาด", person.absent_count],
      ] as const) counts[status] = (counts[status] ?? 0) + Number(count);
    }
  }
  const peopleTotal = people.length;
  const monthlyContext = view === "monthly" && classroomId
    ? await Promise.all([
        db.execute<CheckedDaysRow[]>(
          `SELECT COUNT(DISTINCT attendance_date) checked_days
           FROM student_attendance_sessions
           WHERE classroom_id=:classroomId
             AND academic_year_id=:academicYearId
             AND attendance_date>=:monthStart
             AND attendance_date<:monthEnd
             AND status IN ('submitted','locked')`,
          { academicYearId, classroomId, monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
        ),
        db.execute<TermRangeRow[]>(
          `SELECT DATE_FORMAT(t.starts_on,'%Y-%m-%d') starts_on,
                  DATE_FORMAT(t.ends_on,'%Y-%m-%d') ends_on
           FROM terms t
           INNER JOIN classrooms c ON c.academic_year_id=t.academic_year_id
           WHERE c.id=:classroomId
             AND t.starts_on<:monthEnd
             AND t.ends_on>=:monthStart
           ORDER BY t.starts_on`,
          { classroomId, monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
        ),
        db.execute<CalendarDayRow[]>(
          `SELECT DATE_FORMAT(calendar_date,'%Y-%m-%d') calendar_date,day_type
           FROM school_calendar
           WHERE calendar_date>=:monthStart AND calendar_date<:monthEnd`,
          { monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
        ),
      ])
    : null;
  const checkedDays = Number(monthlyContext?.[0][0][0]?.checked_days ?? 0);
  const expectedDays = monthlyContext
    ? countExpectedSchoolDays({
        calendarDays: monthlyContext[2][0].map((day) => ({ date: day.calendar_date, type: day.day_type })),
        endExclusive: selectedMonthRange.end,
        ranges: monthlyContext[1][0].map((term) => ({ end: term.ends_on, start: term.starts_on })),
        start: selectedMonthRange.start,
        through: today,
      })
    : 0;
  const page = clampPage(requestedPage, peopleTotal, PAGE_SIZE);
  const peopleOffset = pageOffset(page, PAGE_SIZE);
  const pagedPeople = people.slice(peopleOffset, peopleOffset + PAGE_SIZE);
  const total = Object.values(counts).reduce((sum, value) => sum + Number(value), 0);
  const authorizedLateCount = Number(counts["ขออนุญาตเข้าสาย"] ?? 0);
  const ordinaryPresentCount = Number(counts["มาเรียน"] ?? 0);
  const activityCount = Number(counts["กิจกรรม"] ?? 0);
  const presentCount = ordinaryPresentCount + activityCount + authorizedLateCount;
  const lateCount = Number(counts["สาย"] ?? 0);
  const leaveCount = Number(counts["ลาป่วย"] ?? 0) + Number(counts["ลากิจ"] ?? 0);
  const absentCount = Number(counts["ขาด"] ?? 0);
  const attendedCount = presentCount + lateCount;
  const attendanceRate = total ? Math.round((attendedCount / total) * 100) : 0;
  const monthlySummary = monthlyAttendanceSummary({
    absent: absentCount,
    authorizedLate: authorizedLateCount,
    checkedDays,
    expectedDays,
    late: lateCount,
    leave: leaveCount,
    present: ordinaryPresentCount + activityCount,
    studentCount: peopleTotal,
    total,
  });
  const monthlyCompletionRate = attendancePercentage(
    Math.min(monthlySummary.checkedDays, monthlySummary.expectedDays),
    monthlySummary.expectedDays,
  );
  const reportTitle = hasTeacherPermissions(user.role) ? "สรุปห้องที่ปรึกษา" : "รายงานการมาเรียน";
  const reportDescription = view === "daily"
    ? hasTeacherPermissions(user.role)
      ? `${formatThaiDate(date)} · ห้อง ${classroom?.name ?? "-"}`
      : `${formatThaiDate(date)} · ภาพรวมทุกห้อง`
    : `เดือน ${month} · ห้อง ${classroom?.name ?? "-"}`;

  return (
    <div className="campus-report space-y-6">
      <ReportHeader
        activeView={view === "monthly" ? `?view=monthly&classroomId=${classroomId}&month=${month}#room-detail` : `?view=daily&classroomId=${classroomId}&date=${date}&focus=${focus}#school-overview`}
        description={reportDescription}
        title={reportTitle}
        views={[
          { href: `?view=daily&classroomId=${classroomId}&date=${date}&focus=${focus}#school-overview`, label: "ภาพรวมรายวัน" },
          { href: `?view=daily&classroomId=${classroomId}&date=${date}&focus=${focus}#room-detail`, label: "รายห้องรายวัน" },
          { href: `?view=monthly&classroomId=${classroomId}&month=${month}#room-detail`, label: "รายห้องรายเดือน" },
          { href: `/reports/attendance/absent?date=${date}`, label: "รายการติดตาม" },
        ]}
      />

      {overview.length ? (
        <AttendanceSchoolOverview classroomId={classroomId} date={date} focus={focus} rooms={overview} />
      ) : null}
      <section className="scroll-mt-24 space-y-4" id="room-detail">
      <div className="rounded-lg border bg-white px-4 py-3 ring-1 ring-inset ring-brand-soft-hover">
        <p className="text-sm text-muted-foreground">รายละเอียดห้องที่เลือก</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <p className="text-lg font-semibold">{classroom?.name ?? "-"}</p>
          <p className="text-sm text-muted-foreground">{view === "daily" ? formatThaiDate(date) : `เดือน ${month}`}</p>
        </div>
      </div>
      {view === "monthly" ? (
        <div className="space-y-3">
          <section aria-label="ฐานการคำนวณรายเดือน" className="grid overflow-hidden rounded-xl border bg-white sm:grid-cols-3 sm:divide-x">
            <MonthlyBasis label="นักเรียนในห้อง" unit="คน" value={monthlySummary.studentCount} />
            <MonthlyBasis
              detail={monthlySummary.expectedDays ? `${formatAttendancePercentage(monthlyCompletionRate)} ของวันที่ควรเช็กถึงวันนี้` : "ยังไม่มีวันเรียนในช่วงที่เลือก"}
              label="ความครบถ้วน"
              unit="วัน"
              value={monthlySummary.expectedDays
                ? `${monthlySummary.checkedDays.toLocaleString("th-TH")} / ${monthlySummary.expectedDays.toLocaleString("th-TH")}`
                : monthlySummary.checkedDays}
            />
            <MonthlyBasis
              detail={monthlyRecordedResultsDetail({
                checkedDays: monthlySummary.checkedDays,
                recordedResults: monthlySummary.recordedStudentDays,
                studentCount: monthlySummary.studentCount,
              })}
              label="ผลที่บันทึก"
              unit="รายการ"
              value={monthlySummary.recordedStudentDays}
            />
          </section>
          <MetricStrip className="grid-cols-2 lg:grid-cols-6" items={[
            { detail: total ? `มาเรียน ${attendedCount.toLocaleString("th-TH")} จาก ${total.toLocaleString("th-TH")} ผลที่บันทึก` : "ยังไม่มีผลเช็กชื่อ", label: "อัตรามาเรียน", tone: "success", value: formatAttendancePercentage(monthlySummary.attendanceRate) },
            { detail: `${activityCount.toLocaleString("th-TH")} รายการ`, label: "กิจกรรม", tone: "info", value: formatAttendancePercentage(attendancePercentage(activityCount, total)) },
            { detail: `${authorizedLateCount.toLocaleString("th-TH")} รายการ`, label: "ขออนุญาตเข้าสาย", tone: "info", value: formatAttendancePercentage(monthlySummary.authorizedLateRate) },
            { detail: `${lateCount.toLocaleString("th-TH")} รายการ`, label: "สาย", tone: "warning", value: formatAttendancePercentage(monthlySummary.lateRate) },
            { detail: `${leaveCount.toLocaleString("th-TH")} รายการ`, label: "ลา", tone: "info", value: formatAttendancePercentage(monthlySummary.leaveRate) },
            { detail: `${absentCount.toLocaleString("th-TH")} รายการ`, label: "ขาด", tone: "danger", value: formatAttendancePercentage(monthlySummary.absentRate) },
          ]} />
        </div>
      ) : (
        <MetricStrip className="grid-cols-2 lg:grid-cols-7" items={[
          { detail: total ? `อัตรามาเรียน ${attendanceRate}%` : "ยังไม่มีข้อมูล", label: "ผลที่บันทึก", tone: "info", unit: "รายการ", value: total.toLocaleString("th-TH") },
          { detail: `กิจกรรม ${activityCount.toLocaleString("th-TH")} · ขอเข้าสาย ${authorizedLateCount.toLocaleString("th-TH")}`, label: "มาเรียนรวม", tone: "success", unit: "คน", value: presentCount.toLocaleString("th-TH") },
          { label: "กิจกรรม", tone: "info", unit: "คน", value: activityCount.toLocaleString("th-TH") },
          { label: "ขออนุญาตเข้าสาย", tone: "info", unit: "คน", value: authorizedLateCount.toLocaleString("th-TH") },
          { label: "สาย", tone: "warning", unit: "คน", value: lateCount.toLocaleString("th-TH") },
          { label: "ลา", tone: "info", unit: "คน", value: leaveCount.toLocaleString("th-TH") },
          { label: "ขาด", tone: "danger", unit: "คน", value: absentCount.toLocaleString("th-TH") },
        ]} />
      )}
      <FilterToolbar className="space-y-4" label="ตัวกรองรายงานการมาเรียน">
        <header>
          <h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="h-5 w-5" />เลือกช่วงรายงาน</h2>
          <p className="mt-1 text-sm text-muted-foreground">เลือกห้องและช่วงเวลา ส่วน Admin เปิดโหมดจัดการเมื่อต้องแก้หรือล้างข้อมูล</p>
        </header>
      <form className="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
        <input type="hidden" name="view" value={view} />
        <input type="hidden" name="focus" value={focus} />
        {manageMode ? <input type="hidden" name="mode" value="manage" /> : null}
        <label className="space-y-1.5 text-sm font-medium">
          <span>ห้องเรียน</span>
          <Select name="classroomId" defaultValue={String(classroomId)}>{classrooms.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          <span>{view === "daily" ? "วันที่" : "เดือน"}</span>
          <Input name={view === "daily" ? "date" : "month"} type={view === "daily" ? "date" : "month"} defaultValue={view === "daily" ? date : month} />
        </label>
        <SubmitButton className="w-full" pendingText="กำลังเปิดรายงาน" variant="outline">เปิดรายงาน</SubmitButton>
      </form>
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        {view === "daily" ? (
          <Button asChild className="w-full sm:w-auto" variant="ghost">
            <Link href={`?view=daily&classroomId=${classroomId}&date=${bangkokNow().date}&focus=${focus}${manageMode ? "&mode=manage" : ""}#room-detail`}>วันนี้</Link>
          </Button>
        ) : (
          <Button asChild className="w-full sm:w-auto" variant="ghost">
            <Link href={`?view=monthly&classroomId=${classroomId}&month=${bangkokNow().date.slice(0, 7)}${manageMode ? "&mode=manage" : ""}#room-detail`}>เดือนนี้</Link>
          </Button>
        )}
        {user.role === "admin" ? (
          <Button asChild className="w-full sm:w-auto sm:ml-auto" variant={manageMode ? "destructive" : "outline"}>
            <Link href={manageMode ? `?view=${view}&classroomId=${classroomId}&date=${date}&month=${month}&focus=${focus}#room-detail` : `?view=${view}&classroomId=${classroomId}&date=${date}&month=${month}&focus=${focus}&mode=manage#room-detail`}>
              <Settings2 className="h-4 w-4" />
              {manageMode ? "ออกจากโหมดจัดการ" : "เปิดโหมดแก้ไข/ล้างข้อมูล"}
            </Link>
          </Button>
        ) : null}
      </div>
      </FilterToolbar>
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <Button asChild className="w-full sm:w-auto" variant="outline">
          <Link href={`/reports/export/student-attendance.csv?view=${view}&classroomId=${classroomId}&date=${date}&month=${month}`}>Export Excel</Link>
        </Button>
        {view === "daily" ? (
          <>
            {!hasTeacherPermissions(user.role) ? <PdfExportButton enabled params={{ date }} report="studentDay" /> : null}
            <PdfExportButton enabled params={{ classroomId, date }} report="studentRoomDay" />
          </>
        ) : (
          <PdfExportButton enabled params={{ classroomId, month }} report="studentRoom" />
        )}
      </div>
      <section className="space-y-4" aria-labelledby="attendance-people-title">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 font-semibold" id="attendance-people-title"><Users className="h-5 w-5" />รายบุคคล</h2>
            <p className="mt-1 text-sm text-muted-foreground">นักเรียน {peopleTotal.toLocaleString("th-TH")} คน แสดงหน้าละ {PAGE_SIZE} รายการ</p>
            {view === "monthly" ? <p className="mt-1 text-xs text-muted-foreground">เลขที่ในสรุปรายเดือนแสดงตามสิ้นเดือนที่เลือก; รายงานรายวันคงเลขที่ ณ วันที่เช็กชื่อ</p> : null}
          </div>
          {manageMode && view === "daily" ? <Button asChild className="self-start sm:self-auto" variant="outline"><Link href={`/homeroom?classroomId=${classroomId}&date=${date}`}>แก้ไขข้อมูล</Link></Button> : null}
        </header>
        <AttendancePersonMobileList classroomId={classroomId} month={month} people={pagedPeople} view={view} />
        <AttendancePersonDesktopTable classroomId={classroomId} month={month} people={pagedPeople} view={view} />
        <PaginationControls
          currentPage={page}
          pageSize={PAGE_SIZE}
          params={params}
          pathname="/reports/attendance"
          total={peopleTotal}
        />
      </section>
      {manageMode && view === "daily" && total > 0 ? (
        <details className="rounded-lg border bg-white p-4">
          <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
            เครื่องมือผู้ดูแล: ล้างรอบเช็คชื่อห้อง {classroom?.name}
          </summary>
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50/40 p-4">
            <ClassAttendanceResetActionForm classroomId={classroomId} date={date} />
            <p className="mt-2 text-sm text-muted-foreground">หลังล้างแล้ว ครูสามารถเช็คชื่อห้องนี้ใหม่ได้</p>
          </div>
        </details>
      ):null}
      <p className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarRange className="h-4 w-4" />หนึ่งรายการหมายถึงผลเช็กชื่อของนักเรียน 1 คนใน 1 วัน และคำนวณเฉพาะรอบที่ส่งแล้วหรือถูกล็อก</p>
      </section>
    </div>
  );
}

function MonthlyBasis({ detail, label, unit, value }: { detail?: string; label: string; unit: string; value: number | string }) {
  const displayValue = typeof value === "number" ? value.toLocaleString("th-TH") : value;
  return (
    <div className="p-4 sm:p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{displayValue} <span className="text-sm font-medium text-muted-foreground">{unit}</span></p>
      {detail ? <p className="mt-1 text-xs text-muted-foreground">{detail}</p> : null}
    </div>
  );
}
