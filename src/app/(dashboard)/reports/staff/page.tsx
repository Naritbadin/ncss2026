import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { CheckCircle2, Settings2 } from "lucide-react";

import { verifyTeacherAttendanceFromForm } from "@/actions/attendance";
import { StaffAttendanceEditActionForm, StaffAttendanceResetActionForm, StaffEarlyCheckoutActionForm } from "@/components/admin-attendance-forms";
import { InlineActionForm } from "@/components/inline-action-form";
import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { PdfExportButton } from "@/components/pdf-export-button";
import { ReportHeader } from "@/components/report-header";
import { StaffDailyOverview, staffDailyFocusLabel } from "@/components/staff-daily-overview";
import { Button } from "@/components/ui/button";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { Input } from "@/components/ui/input";
import { MetricStrip } from "@/components/ui/metric-strip";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import {
  filterStaffDailyRows,
  normalizeStaffDailyFocus,
  prioritizeStaffMonthlyRows,
  staffMonthlyAttendanceRate,
} from "@/lib/attendance-dashboard";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { bangkokNow, formatThaiDate, monthRange, normalizeDateInput, normalizeMonthInput } from "@/lib/school-time";
import { staffAdminEarlyCheckoutDecision } from "@/lib/staff-checkout-policy";
import { activeStaffInRangeSql, activeStaffOnDateSql } from "@/lib/staff-roster";

export const dynamic = "force-dynamic";

type DailyRow = RowDataPacket & {
  user_id: number;
  attendance_id: number | null;
  fullname: string;
  time_in: string | null;
  time_out: string | null;
  status: string;
  is_verified: number;
};

type MonthlyRow = RowDataPacket & {
  user_id: number;
  fullname: string;
  work_count: number;
  late_count: number;
  leave_count: number;
  official_count: number;
  absent_count: number;
  unknown_count: number;
  total_count: number;
};

type Props = { searchParams?: Promise<{ date?: string; filter?: string; mode?: string; month?: string; page?: string; view?: string }> };

const PAGE_SIZE = 25;

export default async function StaffReport({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const params = await searchParams;
  const requestedPage = pageParam(params?.page);
  const now = bangkokNow();
  const today = now.date;
  const view = params?.view === "monthly" ? "monthly" : "daily";
  const manageMode = user.role === "admin" && view === "daily" && params?.mode === "manage";
  const date = normalizeDateInput(params?.date) ?? today;
  const month = normalizeMonthInput(params?.month) ?? today.slice(0, 7);
  const selectedMonthRange = monthRange(month)!;
  const dailyFilter = normalizeStaffDailyFocus(params?.filter, user.role);
  const activeRosterWhere = view === "daily"
    ? activeStaffOnDateSql("date")
    : activeStaffInRangeSql("monthStart", "monthEnd");
  const baseWhere = user.role === "teacher" || user.role === "trainee"
    ? "u.id=:userId"
    : `u.role IN ('teacher','admin','trainee')
       AND u.deleted_at IS NULL
       AND ${activeRosterWhere}`;

  const [daily] = view === "daily"
    ? await db.execute<DailyRow[]>(
        `SELECT u.id user_id,ta.id attendance_id,CONCAT(u.prefix,u.firstname,' ',u.lastname) fullname,
         ta.time_in,ta.time_out,COALESCE(ta.status,'ยังไม่ลงเวลา') status,COALESCE(ta.is_verified,FALSE) is_verified
         FROM users u
         LEFT JOIN teachers t ON t.user_id=u.id
         LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id AND ta.attendance_date=:date
         WHERE ${baseWhere} ORDER BY u.firstname`,
        user.role === "teacher" || user.role === "trainee" ? { date, userId: user.id } : { date },
      )
    : [[] as DailyRow[], []];

  const [monthly] = view === "monthly"
    ? await db.execute<MonthlyRow[]>(
        `SELECT u.id user_id,CONCAT(u.prefix,u.firstname,' ',u.lastname) fullname,
         SUM(ta.status='มาปฏิบัติงาน') work_count,SUM(ta.status='สาย') late_count,
         SUM(ta.status IN ('ลากิจ','ลาป่วย','ลาคลอด','ลาอุปสมบท')) leave_count,
         SUM(ta.status='ไปราชการ') official_count,SUM(ta.status='ขาด') absent_count,
         SUM(ta.status='ไม่ทราบสาเหตุ') unknown_count,COUNT(ta.id) total_count
         FROM users u
         LEFT JOIN teachers t ON t.user_id=u.id
         LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id
           AND ta.attendance_date >= :monthStart
           AND ta.attendance_date < :monthEnd
         WHERE ${baseWhere}
         GROUP BY u.id,u.prefix,u.firstname,u.lastname ORDER BY u.firstname`,
        user.role === "teacher" || user.role === "trainee"
          ? { monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start, userId: user.id }
          : { monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
      )
    : [[] as MonthlyRow[], []];

  const monthlyWorkTotal = monthly.reduce((sum, row) => sum + Number(row.work_count ?? 0), 0);
  const monthlyLateTotal = monthly.reduce((sum, row) => sum + Number(row.late_count ?? 0), 0);
  const monthlyLeaveTotal = monthly.reduce((sum, row) => sum + Number(row.leave_count ?? 0), 0);
  const monthlyOfficialTotal = monthly.reduce((sum, row) => sum + Number(row.official_count ?? 0), 0);
  const monthlyAbsentTotal = monthly.reduce((sum, row) => sum + Number(row.absent_count ?? 0), 0);
  const monthlyUnknownTotal = monthly.reduce((sum, row) => sum + Number(row.unknown_count ?? 0), 0);
  const reportDescription = view === "daily" ? formatThaiDate(date) : `เดือน ${month}`;
  const filteredDaily = view === "daily" ? filterStaffDailyRows(daily, dailyFilter) : daily;
  const prioritizedMonthly = view === "monthly" ? prioritizeStaffMonthlyRows(monthly) : monthly;
  const displayRows = view === "daily" ? filteredDaily : prioritizedMonthly;
  const displayTotal = displayRows.length;
  const page = clampPage(requestedPage, displayTotal, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const pagedDaily = filteredDaily.slice(offset, offset + PAGE_SIZE);
  const pagedMonthly = prioritizedMonthly.slice(offset, offset + PAGE_SIZE);
  const dailyFilterLabel = staffDailyFocusLabel(dailyFilter);
  const earlyCheckoutMinutes = user.role === "admin" && date === today ? now.minutes : null;

  return (
    <div className="campus-report space-y-6">
      <ReportHeader
        actions={(
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <Button asChild className="w-full sm:w-auto" variant="outline">
              <Link href={`/reports/export/staff-attendance.csv?view=${view}&date=${date}&month=${month}`}>Export Excel</Link>
            </Button>
            {user.role === "teacher" || user.role === "trainee" ? (
              view === "monthly" ? <PdfExportButton enabled params={{ month, userId: user.id }} report="staffPersonal" /> : null
            ) : (
              <PdfExportButton
                enabled
                params={view === "daily" ? { date } : { month }}
                report={view === "daily" ? "staffDay" : "staffMonth"}
              />
            )}
          </div>
        )}
        activeView={view === "daily"
          ? `/reports/staff?view=daily&date=${date}&filter=${dailyFilter}${manageMode ? "&mode=manage" : ""}`
          : `/reports/staff?view=monthly&month=${month}`}
        description={reportDescription}
        title="รายงานการมาปฏิบัติงาน"
        views={[
          { href: `/reports/staff?view=daily&date=${date}&filter=${dailyFilter}${manageMode ? "&mode=manage" : ""}`, label: "รายวัน" },
          { href: `/reports/staff?view=monthly&month=${month}`, label: "รายเดือน" },
          { href: `/reports/staff?view=monthly&month=${month}#staff-list`, label: "รายบุคคล" },
        ]}
      />

      {view === "daily" ? (
        <StaffDailyOverview date={date} focus={dailyFilter} manageMode={manageMode} rows={daily} />
      ) : (
        <MetricStrip
          className="grid-cols-2 lg:grid-cols-4"
          items={[
            { label: "มาทำงาน", unit: "วัน", value: monthlyWorkTotal },
            { label: "สาย", unit: "วัน", value: monthlyLateTotal },
            { detail: `ลา ${monthlyLeaveTotal} · ราชการ ${monthlyOfficialTotal}`, label: "ลา / ราชการ", unit: "วัน", value: monthlyLeaveTotal + monthlyOfficialTotal },
            { detail: `ขาด ${monthlyAbsentTotal} · ไม่ทราบ ${monthlyUnknownTotal}`, label: "ขาด / ไม่ทราบ", unit: "วัน", value: monthlyAbsentTotal + monthlyUnknownTotal },
          ]}
        />
      )}

      <FilterToolbar label="เลือกช่วงรายงานบุคลากร">
        <div className="space-y-3">
          <form className="grid gap-2 sm:max-w-md sm:grid-cols-[1fr_auto] sm:items-end">
            <input type="hidden" name="view" value={view} />
            {view === "daily" ? <input type="hidden" name="filter" value={dailyFilter} /> : null}
            {manageMode ? <input type="hidden" name="mode" value="manage" /> : null}
            <label className="space-y-1.5 text-sm font-medium" htmlFor="staff-report-period">
              <span>{view === "daily" ? "วันที่รายงาน" : "เดือนที่รายงาน"}</span>
              <Input
                defaultValue={view === "daily" ? date : month}
                id="staff-report-period"
                name={view === "daily" ? "date" : "month"}
                type={view === "daily" ? "date" : "month"}
              />
            </label>
            <SubmitButton className="w-full" pendingText="กำลังเปิด" variant="outline">เปิดรายงาน</SubmitButton>
          </form>
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <Button asChild className="w-full sm:w-auto" variant="ghost">
              <Link href={view === "daily"
                ? `?view=daily&date=${today}&filter=${dailyFilter}${manageMode ? "&mode=manage" : ""}`
                : `?view=monthly&month=${today.slice(0, 7)}${manageMode ? "&mode=manage" : ""}`}>
                {view === "daily" ? "วันนี้" : "เดือนนี้"}
              </Link>
            </Button>
            {user.role === "admin" && view === "daily" ? (
              <Button asChild className="w-full sm:ml-auto sm:w-auto" variant={manageMode ? "secondary" : "outline"}>
                <Link href={manageMode
                  ? `?view=${view}&date=${date}&month=${month}&filter=${dailyFilter}`
                  : `?view=${view}&date=${date}&month=${month}&filter=${dailyFilter}&mode=manage`}>
                  <Settings2 className="h-4 w-4" />
                  {manageMode ? "ออกจากโหมดจัดการ" : "เปิดโหมดแก้ไข/ล้างข้อมูล"}
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </FilterToolbar>

      {manageMode ? (
        <section className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm text-warning-foreground" aria-label="สถานะโหมดจัดการข้อมูล">
          <Settings2 className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
          <div>
            <p className="font-semibold">กำลังใช้โหมดแก้ไขและล้างข้อมูล</p>
            <p className="mt-1">เปิดเครื่องมือแยกเป็นรายคน การแก้ไขและล้างข้อมูลต้องระบุเหตุผลเพื่อบันทึกใน Audit Log</p>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="staff-list-heading" className="scroll-mt-24 space-y-4" id="staff-list">
        <div>
          <h2 className="text-lg font-semibold" id="staff-list-heading">
            {view === "daily" ? "รายชื่อบุคลากร" : "สรุปรายเดือน"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {view === "daily"
              ? `${formatThaiDate(date)} · แสดง ${filteredDaily.length.toLocaleString("th-TH")} คน · ตัวกรอง: ${dailyFilterLabel}`
              : `บุคลากร ${monthly.length} คนในเดือน ${month}`}
          </p>
        </div>

        {view === "daily" ? (
          <>
            <StaffDailyMobileList
              canManage={manageMode}
              canVerify={user.role === "admin"}
              date={date}
              earlyCheckoutMinutes={earlyCheckoutMinutes}
              rows={pagedDaily}
            />
            <div className="hidden lg:block">
              <Table className="min-w-[960px]" containerClassName="border" scrollLabel="รายชื่อและเวลาปฏิบัติงานของบุคลากร">
                <caption className="sr-only">รายงานประจำวันที่ {formatThaiDate(date)} เรียงตามเวลาเข้า ผู้ที่ยังไม่ลงเวลาอยู่ท้ายรายการ</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead>บุคลากร</TableHead>
                    <TableHead className="text-right">เวลาเข้า</TableHead>
                    <TableHead className="text-right">เวลากลับ</TableHead>
                    <TableHead>สถานะ</TableHead>
                    <TableHead>ตรวจสอบ</TableHead>
                    {manageMode ? <TableHead className="w-[26rem]">จัดการ</TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedDaily.length ? pagedDaily.map((row) => (
                    <TableRow key={row.user_id}>
                      <TableCell><Link className="inline-flex min-h-11 items-center font-medium hover:underline" href={`/reports/staff/people/${row.user_id}`}>{row.fullname}</Link></TableCell>
                      <TableCell className="text-right tabular-nums whitespace-nowrap">{row.time_in ?? "-"}</TableCell>
                      <TableCell className="text-right tabular-nums whitespace-nowrap">{row.time_out ?? "-"}</TableCell>
                      <TableCell><StatusBadge status={row.status} /></TableCell>
                      <TableCell>
                        <div className="space-y-2">
                          <StaffVerificationControl canVerify={user.role === "admin"} row={row} />
                          <StaffEarlyCheckoutControl minutes={earlyCheckoutMinutes} row={row} />
                        </div>
                      </TableCell>
                      {manageMode ? (
                        <TableCell>
                          <details className="rounded-lg border bg-card">
                            <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                              เปิดเครื่องมือแก้ไข
                            </summary>
                            <div className="space-y-3 border-t bg-muted/20 p-3">
                              <StaffAttendanceEditForm date={date} row={row} stacked />
                              {row.attendance_id ? <StaffAttendanceResetForm attendanceId={row.attendance_id} stacked /> : null}
                            </div>
                          </details>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell className="h-24 text-center text-muted-foreground" colSpan={manageMode ? 6 : 5}>ไม่มีบุคลากรในตัวกรองนี้</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </>
        ) : (
          <>
            <StaffMonthlyMobileList month={month} rows={pagedMonthly} />
            <div className="hidden lg:block">
              <Table className="report-numeric-table min-w-[960px]" containerClassName="border" scrollLabel="สรุปการมาปฏิบัติงานรายเดือนของบุคลากร">
                <caption className="sr-only">ผลรายเดือน หน่วยวัน และอัตรามาปฏิบัติงาน หน่วยเปอร์เซ็นต์</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead rowSpan={2}>บุคลากร</TableHead>
                    <TableHead colSpan={6} scope="colgroup" className="border-x text-center">ผลรายเดือน (วัน)</TableHead>
                    <TableHead rowSpan={2} className="text-right">อัตรามาปฏิบัติงาน</TableHead>
                  </TableRow>
                  <TableRow>
                    <TableHead className="text-right text-emerald-800">มา</TableHead>
                    <TableHead className="text-right text-amber-900">สาย</TableHead>
                    <TableHead className="text-right text-sky-900">ลา</TableHead>
                    <TableHead className="text-right text-violet-900">ราชการ</TableHead>
                    <TableHead className="text-right text-rose-800">ขาด</TableHead>
                    <TableHead className="text-right">ไม่ทราบ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedMonthly.map((row) => (
                    <TableRow key={row.user_id}>
                      <TableCell><Link className="inline-flex min-h-11 items-center font-medium hover:underline" href={`/reports/staff/people/${row.user_id}?month=${month}`}>{row.fullname}</Link></TableCell>
                      <StaffMonthlyCountCell value={row.work_count} />
                      <StaffMonthlyCountCell value={row.late_count} />
                      <StaffMonthlyCountCell value={row.leave_count} />
                      <StaffMonthlyCountCell value={row.official_count} />
                      <StaffMonthlyCountCell value={row.absent_count} />
                      <StaffMonthlyCountCell value={row.unknown_count} />
                      <TableCell className="font-semibold">{staffMonthlyAttendanceRate(row)}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}

        <PaginationControls
          currentPage={page}
          pageSize={PAGE_SIZE}
          params={params}
          pathname="/reports/staff"
          total={displayTotal}
        />
      </section>
    </div>
  );
}

function StaffDailyMobileList({
  canManage,
  canVerify,
  date,
  earlyCheckoutMinutes,
  rows,
}: {
  canManage: boolean;
  canVerify: boolean;
  date: string;
  earlyCheckoutMinutes: number | null;
  rows: DailyRow[];
}) {
  return (
    <div className="divide-y overflow-hidden rounded-lg border bg-card lg:hidden">
      {rows.length ? (
        rows.map((row) => (
          <article className="space-y-3 p-4 odd:bg-card even:bg-table-row-stripe" key={row.user_id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <Link className="flex min-h-11 items-center break-words font-medium hover:underline" href={`/reports/staff/people/${row.user_id}`}>
                  {row.fullname}
                </Link>
                <p className="mt-1 text-sm tabular-nums text-muted-foreground">
                  เข้า {row.time_in ?? "-"} · ออก {row.time_out ?? "-"}
                </p>
              </div>
              <StatusBadge status={row.status} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StaffVerificationControl canVerify={canVerify} row={row} />
              <Link className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline" href={`/reports/staff/people/${row.user_id}`}>
                ดูประวัติ
              </Link>
            </div>
            <StaffEarlyCheckoutControl minutes={earlyCheckoutMinutes} row={row} />
            {canManage ? (
              <details className="rounded-md border bg-muted/30 p-3">
                <summary className="cursor-pointer text-sm font-medium text-muted-foreground">แก้ไขเวลาหรือสถานะ</summary>
                <div className="mt-3 space-y-3">
                  <StaffAttendanceEditForm date={date} row={row} stacked />
                  {row.attendance_id ? <StaffAttendanceResetForm attendanceId={row.attendance_id} stacked /> : null}
                </div>
              </details>
            ) : null}
          </article>
        ))
      ) : (
        <div className="px-5 py-8 text-center text-foreground">
          <CheckCircle2 className="mx-auto h-6 w-6" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium">ไม่มีบุคลากรในตัวกรองนี้</p>
          <p className="mt-1 text-xs text-muted-foreground">เลือก “ทั้งหมด” เพื่อดูรายชื่อครบทุกคน</p>
        </div>
      )}
    </div>
  );
}

function StaffVerificationControl({ canVerify, row }: { canVerify: boolean; row: DailyRow }) {
  if (!row.attendance_id) {
    return <span className="text-sm text-muted-foreground">ยังไม่มีรายการให้ตรวจ</span>;
  }
  if (row.is_verified) {
    return <StatusBadge status="ตรวจสอบแล้ว" />;
  }
  if (!canVerify) {
    return <StatusBadge status="รอตรวจสอบ" />;
  }
  return (
    <InlineActionForm action={verifyTeacherAttendanceFromForm} successMessage="ตรวจสอบรายการเรียบร้อยแล้ว">
      <input name="attendanceId" type="hidden" value={row.attendance_id} />
      <SubmitButton pendingText="กำลังยืนยัน" size="sm">
        ยืนยันการตรวจสอบ
      </SubmitButton>
    </InlineActionForm>
  );
}

function StaffEarlyCheckoutControl({ minutes, row }: { minutes: number | null; row: DailyRow }) {
  if (minutes === null) return null;
  const decision = staffAdminEarlyCheckoutDecision({
    minutes,
    timeIn: row.time_in,
    timeOut: row.time_out,
  });
  if (!decision.allowed) return null;

  return (
    <details className="rounded-md border border-warning/30 bg-warning-soft p-2">
      <summary className="cursor-pointer text-sm font-medium text-warning-foreground">ลงเวลากลับก่อนเวลา</summary>
      <div className="mt-2">
        <StaffEarlyCheckoutActionForm teacherId={row.user_id} />
      </div>
    </details>
  );
}

function StaffMonthlyMobileList({ month, rows }: { month: string; rows: MonthlyRow[] }) {
  return (
    <div className="divide-y overflow-hidden rounded-lg border bg-card lg:hidden">
      {rows.map((row) => (
        <Link
          className="block p-4 odd:bg-card even:bg-table-row-stripe transition-colors hover:bg-table-row-hover focus-visible:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
          href={`/reports/staff/people/${row.user_id}?month=${month}`}
          key={row.user_id}
        >
          <p className="font-medium">{row.fullname}</p>
          <p className="mt-1 text-xs text-muted-foreground">ผลรายเดือน (วัน)</p>
          <div className="mt-2 grid grid-cols-4 gap-2 text-center text-sm sm:grid-cols-7">
            <MiniCount label="มา" value={row.work_count} />
            <MiniCount label="สาย" value={row.late_count} />
            <MiniCount label="ลา" value={row.leave_count} />
            <MiniCount label="ราชการ" value={row.official_count} />
            <MiniCount label="ขาด" value={row.absent_count} />
            <MiniCount label="ไม่ทราบ" value={row.unknown_count} />
            <MiniCount label="อัตรามาปฏิบัติงาน" value={`${staffMonthlyAttendanceRate(row)}%`} />
          </div>
        </Link>
      ))}
    </div>
  );
}

function MiniCount({ label, value }: { label: string; value: number | string }) {
  return (
    <span className="rounded-md bg-muted px-2 py-2">
      <span className="block text-xs text-muted-foreground">{label}</span>
      <span className="block font-semibold tabular-nums">{typeof value === "number" || value == null ? Number(value ?? 0).toLocaleString("th-TH") : value}</span>
    </span>
  );
}

function StaffMonthlyCountCell({ value }: { value: number | string | null }) {
  const count = Number(value ?? 0);
  return <TableCell className={count ? "font-medium" : "text-muted-foreground"}>{count.toLocaleString("th-TH")}</TableCell>;
}

function StaffAttendanceEditForm({
  date,
  row,
  stacked = false,
}: {
  date: string;
  row: DailyRow;
  stacked?: boolean;
}) {
  return (
    <StaffAttendanceEditActionForm
      attendanceDate={date}
      attendanceId={row.attendance_id}
      stacked={stacked}
      status={row.status}
      teacherId={row.user_id}
      timeIn={row.time_in}
      timeOut={row.time_out}
    />
  );
}

function StaffAttendanceResetForm({
  attendanceId,
  stacked = false,
}: {
  attendanceId: number;
  stacked?: boolean;
}) {
  return (
    <StaffAttendanceResetActionForm attendanceId={attendanceId} stacked={stacked} />
  );
}
