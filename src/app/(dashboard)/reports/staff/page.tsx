import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { Settings2 } from "lucide-react";

import { StaffAttendanceEditActionForm, StaffAttendanceResetActionForm } from "@/components/admin-attendance-forms";
import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { PdfExportButton } from "@/components/pdf-export-button";
import { ReportHeader } from "@/components/report-header";
import { Button } from "@/components/ui/button";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { Input } from "@/components/ui/input";
import { MetricStrip } from "@/components/ui/metric-strip";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { bangkokNow, formatThaiDate, monthRange, normalizeDateInput, normalizeMonthInput } from "@/lib/school-time";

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
  const user = await requireRole(["admin", "teacher", "executive"]);
  const params = await searchParams;
  const requestedPage = pageParam(params?.page);
  const today = bangkokNow().date;
  const view = params?.view === "monthly" ? "monthly" : "daily";
  const manageMode = user.role === "admin" && params?.mode === "manage";
  const date = normalizeDateInput(params?.date) ?? today;
  const month = normalizeMonthInput(params?.month) ?? today.slice(0, 7);
  const selectedMonthRange = monthRange(month)!;
  const dailyFilter = ["all", "work", "late", "leave", "official", "absent", "unknown", "missing", "verified"].includes(params?.filter ?? "")
    ? String(params?.filter)
    : "all";
  const baseWhere = user.role === "teacher"
    ? "u.id=:userId"
    : "u.role IN ('teacher','admin') AND u.deleted_at IS NULL";

  const [daily] = view === "daily"
    ? await db.execute<DailyRow[]>(
        `SELECT u.id user_id,ta.id attendance_id,CONCAT(u.prefix,u.firstname,' ',u.lastname) fullname,
         ta.time_in,ta.time_out,COALESCE(ta.status,'ยังไม่ลงเวลา') status,COALESCE(ta.is_verified,FALSE) is_verified
         FROM users u
         LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id AND ta.attendance_date=:date
         WHERE ${baseWhere} ORDER BY u.firstname`,
        user.role === "teacher" ? { date, userId: user.id } : { date },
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
         LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id
           AND ta.attendance_date >= :monthStart
           AND ta.attendance_date < :monthEnd
         WHERE ${baseWhere}
         GROUP BY u.id,u.prefix,u.firstname,u.lastname ORDER BY u.firstname`,
        user.role === "teacher"
          ? { monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start, userId: user.id }
          : { monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
      )
    : [[] as MonthlyRow[], []];

  const count = (status: string) => daily.filter((row) => row.status === status).length;
  const dailyWorkCount = count("มาปฏิบัติงาน");
  const dailyLateCount = count("สาย");
  const dailyOfficialCount = count("ไปราชการ");
  const dailyLeaveCount = daily.filter((row) => ["ลากิจ", "ลาป่วย", "ลาคลอด", "ลาอุปสมบท"].includes(row.status)).length;
  const dailyAbsentCount = count("ขาด");
  const dailyUnknownCount = count("ไม่ทราบสาเหตุ");
  const dailyMissingCount = count("ยังไม่ลงเวลา");
  const dailyVerifiedCount = daily.filter((row) => Boolean(row.is_verified)).length;
  const monthlyWorkTotal = monthly.reduce((sum, row) => sum + Number(row.work_count ?? 0), 0);
  const monthlyLateTotal = monthly.reduce((sum, row) => sum + Number(row.late_count ?? 0), 0);
  const monthlyLeaveTotal = monthly.reduce((sum, row) => sum + Number(row.leave_count ?? 0), 0);
  const monthlyOfficialTotal = monthly.reduce((sum, row) => sum + Number(row.official_count ?? 0), 0);
  const monthlyAbsentTotal = monthly.reduce((sum, row) => sum + Number(row.absent_count ?? 0), 0);
  const monthlyUnknownTotal = monthly.reduce((sum, row) => sum + Number(row.unknown_count ?? 0), 0);
  const reportDescription = view === "daily" ? formatThaiDate(date) : `เดือน ${month}`;
  const filteredDaily = view === "daily"
    ? daily.filter((row) => {
        if (dailyFilter === "work") return row.status === "มาปฏิบัติงาน";
        if (dailyFilter === "late") return row.status === "สาย";
        if (dailyFilter === "official") return row.status === "ไปราชการ";
        if (dailyFilter === "leave") return ["ลากิจ", "ลาป่วย", "ลาคลอด", "ลาอุปสมบท"].includes(row.status);
        if (dailyFilter === "absent") return row.status === "ขาด";
        if (dailyFilter === "unknown") return row.status === "ไม่ทราบสาเหตุ";
        if (dailyFilter === "missing") return row.status === "ยังไม่ลงเวลา";
        if (dailyFilter === "verified") return Boolean(row.is_verified);
        return true;
      })
    : daily;
  const displayRows = view === "daily" ? filteredDaily : monthly;
  const displayTotal = displayRows.length;
  const page = clampPage(requestedPage, displayTotal, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const pagedDaily = filteredDaily.slice(offset, offset + PAGE_SIZE);
  const pagedMonthly = monthly.slice(offset, offset + PAGE_SIZE);
  const dailyFilterLabel = {
    all: "ทั้งหมด",
    work: "มาทำงาน",
    late: "สาย",
    official: "ไปราชการ",
    leave: "ลา",
    absent: "ขาด",
    unknown: "ไม่ทราบสาเหตุ",
    missing: "ยังไม่ลงเวลา",
    verified: "ตรวจสอบแล้ว",
  }[dailyFilter];

  return (
    <div className="space-y-6">
      <ReportHeader
        actions={(
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <Button asChild className="w-full sm:w-auto" variant="outline">
              <Link href={`/reports/export/staff-attendance.csv?view=${view}&date=${date}&month=${month}`}>Export Excel</Link>
            </Button>
            {user.role === "teacher" ? (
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
          : `/reports/staff?view=monthly&month=${month}${manageMode ? "&mode=manage" : ""}`}
        description={reportDescription}
        title="รายงานการมาปฏิบัติงาน"
        views={[
          { href: `/reports/staff?view=daily&date=${date}&filter=${dailyFilter}${manageMode ? "&mode=manage" : ""}`, label: "รายวัน" },
          { href: `/reports/staff?view=monthly&month=${month}${manageMode ? "&mode=manage" : ""}`, label: "รายเดือน" },
          { href: `/reports/staff?view=monthly&month=${month}#staff-list`, label: "รายบุคคล" },
        ]}
      />

      {view === "daily" ? (
        <MetricStrip
          className="sm:grid-cols-3 lg:grid-cols-3"
          items={[
            { active: dailyFilter === "all", detail: "กดเพื่อกรอง", href: staffDailyFilterHref({ date, filter: "all", manageMode }), label: "ทั้งหมด", value: daily.length },
            { active: dailyFilter === "work", detail: "กดเพื่อกรอง", href: staffDailyFilterHref({ date, filter: "work", manageMode }), label: "มาทำงาน", value: dailyWorkCount },
            { active: dailyFilter === "late", detail: "กดเพื่อกรอง", href: staffDailyFilterHref({ date, filter: "late", manageMode }), label: "สาย", value: dailyLateCount },
            { active: dailyFilter === "official", detail: "กดเพื่อกรอง", href: staffDailyFilterHref({ date, filter: "official", manageMode }), label: "ไปราชการ", value: dailyOfficialCount },
            { active: dailyFilter === "leave", detail: "กดเพื่อกรอง", href: staffDailyFilterHref({ date, filter: "leave", manageMode }), label: "ลา", value: dailyLeaveCount },
            { active: dailyFilter === "absent", detail: "กดเพื่อกรอง", href: staffDailyFilterHref({ date, filter: "absent", manageMode }), label: "ขาด", value: dailyAbsentCount },
            { active: dailyFilter === "unknown", detail: "กดเพื่อกรอง", href: staffDailyFilterHref({ date, filter: "unknown", manageMode }), label: "ไม่ทราบสาเหตุ", value: dailyUnknownCount },
            { active: dailyFilter === "missing", detail: "กดเพื่อกรอง", href: staffDailyFilterHref({ date, filter: "missing", manageMode }), label: "ยังไม่ลงเวลา", value: dailyMissingCount },
            { active: dailyFilter === "verified", detail: "กดเพื่อกรอง", href: staffDailyFilterHref({ date, filter: "verified", manageMode }), label: "ตรวจสอบแล้ว", value: dailyVerifiedCount },
          ]}
        />
      ) : (
        <MetricStrip
          className="sm:grid-cols-3 xl:grid-cols-6"
          items={[
            { label: "มาทำงาน", value: monthlyWorkTotal },
            { label: "สาย", value: monthlyLateTotal },
            { label: "ลา", value: monthlyLeaveTotal },
            { label: "ไปราชการ", value: monthlyOfficialTotal },
            { label: "ขาด", value: monthlyAbsentTotal },
            { label: "ไม่ทราบสาเหตุ", value: monthlyUnknownTotal },
          ]}
        />
      )}

      <FilterToolbar label="เลือกช่วงรายงานบุคลากร">
        <div className="space-y-3">
          <form className="grid gap-2 sm:max-w-md sm:grid-cols-[1fr_auto]">
            <input type="hidden" name="view" value={view} />
            {view === "daily" ? <input type="hidden" name="filter" value={dailyFilter} /> : null}
            {manageMode ? <input type="hidden" name="mode" value="manage" /> : null}
            <label className="sr-only" htmlFor="staff-report-period">ช่วงรายงานบุคลากร</label>
            <Input
              defaultValue={view === "daily" ? date : month}
              id="staff-report-period"
              name={view === "daily" ? "date" : "month"}
              type={view === "daily" ? "date" : "month"}
            />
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
            {user.role === "admin" ? (
              <Button asChild className="w-full sm:ml-auto sm:w-auto" variant={manageMode ? "destructive" : "outline"}>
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

      <section aria-labelledby="staff-list-heading" className="scroll-mt-24 space-y-4" id="staff-list">
        <div>
          <h2 className="text-lg font-semibold" id="staff-list-heading">
            {view === "daily" ? "รายชื่อบุคลากร" : "สรุปรายเดือน"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {view === "daily"
              ? `แสดงรายการ: ${dailyFilterLabel}${dailyFilter === "all" ? "" : ` (${filteredDaily.length} คน)`}`
              : `บุคลากร ${monthly.length} คนในเดือน ${month}`}
          </p>
        </div>

        {view === "daily" ? (
          <>
            <StaffDailyMobileList canManage={manageMode} date={date} rows={pagedDaily} />
            <div className="hidden lg:block">
              <Table className="min-w-[960px]" scrollLabel="รายชื่อและเวลาปฏิบัติงานของบุคลากร">
                <TableHeader>
                  <TableRow>
                    <TableHead>บุคลากร</TableHead>
                    <TableHead>เข้า</TableHead>
                    <TableHead>ออก</TableHead>
                    <TableHead>สถานะ</TableHead>
                    <TableHead>ตรวจสอบ</TableHead>
                    {manageMode ? <TableHead className="w-[600px]">จัดการ</TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedDaily.length ? pagedDaily.map((row) => (
                    <TableRow key={row.user_id}>
                      <TableCell><Link className="inline-flex min-h-11 items-center font-medium hover:underline" href={`/reports/staff/people/${row.user_id}`}>{row.fullname}</Link></TableCell>
                      <TableCell>{row.time_in ?? "-"}</TableCell>
                      <TableCell>{row.time_out ?? "-"}</TableCell>
                      <TableCell><StatusBadge status={row.status} /></TableCell>
                      <TableCell><StatusBadge status={row.is_verified ? "ตรวจสอบแล้ว" : "รอตรวจสอบ"} /></TableCell>
                      {manageMode ? (
                        <TableCell className="space-y-2">
                          <StaffAttendanceEditForm date={date} row={row} />
                          {row.attendance_id ? <StaffAttendanceResetForm attendanceId={row.attendance_id} /> : null}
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
              <Table scrollLabel="สรุปการมาปฏิบัติงานรายเดือนของบุคลากร">
                <TableHeader><TableRow><TableHead>บุคลากร</TableHead><TableHead>มา</TableHead><TableHead>สาย</TableHead><TableHead>ลา</TableHead><TableHead>ราชการ</TableHead><TableHead>ขาด</TableHead><TableHead>ไม่ทราบ</TableHead><TableHead>ร้อยละ</TableHead></TableRow></TableHeader>
                <TableBody>
                  {pagedMonthly.map((row) => (
                    <TableRow key={row.user_id}><TableCell><Link className="inline-flex min-h-11 items-center font-medium hover:underline" href={`/reports/staff/people/${row.user_id}?month=${month}`}>{row.fullname}</Link></TableCell><TableCell>{row.work_count}</TableCell><TableCell>{row.late_count}</TableCell><TableCell>{row.leave_count}</TableCell><TableCell>{row.official_count}</TableCell><TableCell>{row.absent_count}</TableCell><TableCell>{row.unknown_count}</TableCell><TableCell>{attendanceRate(row)}%</TableCell></TableRow>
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

function staffDailyFilterHref({
  date,
  filter,
  manageMode,
}: {
  date: string;
  filter: string;
  manageMode: boolean;
}) {
  return `?view=daily&date=${date}&filter=${filter}${manageMode ? "&mode=manage" : ""}`;
}

function StaffDailyMobileList({
  canManage,
  date,
  rows,
}: {
  canManage: boolean;
  date: string;
  rows: DailyRow[];
}) {
  return (
    <div className="divide-y overflow-hidden rounded-lg border bg-card lg:hidden">
      {rows.length ? (
        rows.map((row) => (
          <article className="space-y-3 p-3 sm:p-4" key={row.user_id}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link className="flex min-h-11 items-center truncate font-medium hover:underline" href={`/reports/staff/people/${row.user_id}`}>
                  {row.fullname}
                </Link>
                <p className="mt-1 text-sm text-muted-foreground">
                  เข้า {row.time_in ?? "-"} · ออก {row.time_out ?? "-"}
                </p>
              </div>
              <StatusBadge status={row.status} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={row.is_verified ? "ตรวจสอบแล้ว" : "รอตรวจสอบ"} />
              <Link className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline" href={`/reports/staff/people/${row.user_id}`}>
                ดูประวัติ
              </Link>
            </div>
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
        <div className="py-8 text-center text-sm text-muted-foreground">ไม่มีบุคลากรในตัวกรองนี้</div>
      )}
    </div>
  );
}

function StaffMonthlyMobileList({ month, rows }: { month: string; rows: MonthlyRow[] }) {
  return (
    <div className="divide-y overflow-hidden rounded-lg border bg-card lg:hidden">
      {rows.map((row) => (
        <Link
          className="block p-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 sm:p-4"
          href={`/reports/staff/people/${row.user_id}?month=${month}`}
          key={row.user_id}
        >
          <p className="font-medium">{row.fullname}</p>
          <div className="mt-2 grid grid-cols-4 gap-2 text-center text-sm sm:grid-cols-7">
            <MiniCount label="มา" value={row.work_count} />
            <MiniCount label="สาย" value={row.late_count} />
            <MiniCount label="ลา" value={row.leave_count} />
            <MiniCount label="ราชการ" value={row.official_count} />
            <MiniCount label="ขาด" value={row.absent_count} />
            <MiniCount label="ไม่ทราบ" value={row.unknown_count} />
            <MiniCount label="ร้อยละ" value={`${attendanceRate(row)}%`} />
          </div>
        </Link>
      ))}
    </div>
  );
}

function attendanceRate(row: MonthlyRow) {
  const total = Number(row.total_count);
  return total ? Math.round(((Number(row.work_count) + Number(row.late_count)) / total) * 100) : 0;
}

function MiniCount({ label, value }: { label: string; value: number | string }) {
  return (
    <span className="rounded-md bg-muted px-2 py-2">
      <span className="block text-xs text-muted-foreground">{label}</span>
      <span className="block font-semibold tabular-nums">{value}</span>
    </span>
  );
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
