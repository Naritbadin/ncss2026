import Link from "next/link";
import type { RowDataPacket } from "mysql2";

import { updateTeacherAttendanceAdmin } from "@/actions/attendance";
import { resetTeacherAttendance } from "@/actions/attendance-reset";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate } from "@/lib/school-time";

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
};

type Props = { searchParams?: Promise<{ date?: string; month?: string; view?: string }> };

export default async function StaffReport({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const params = await searchParams;
  const today = bangkokNow().date;
  const view = params?.view === "monthly" ? "monthly" : "daily";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params?.date ?? "") ? String(params?.date) : today;
  const month = /^\d{4}-\d{2}$/.test(params?.month ?? "") ? String(params?.month) : today.slice(0, 7);
  const baseWhere = user.role === "teacher"
    ? "u.id=:userId"
    : "u.role IN ('teacher','admin') AND u.deleted_at IS NULL";

  const [daily] = view === "daily"
    ? await db.execute<DailyRow[]>(
        `SELECT u.id user_id,ta.id attendance_id,CONCAT(u.prefix,u.firstname,' ',u.lastname) fullname,
         ta.time_in,ta.time_out,COALESCE(ta.status,'ยังไม่ลงเวลา') status,COALESCE(ta.is_verified,FALSE) is_verified
         FROM users u LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id AND ta.attendance_date=:date
         WHERE ${baseWhere} ORDER BY u.firstname`,
        user.role === "teacher" ? { date, userId: user.id } : { date },
      )
    : [[] as DailyRow[], []];

  const [monthly] = view === "monthly"
    ? await db.execute<MonthlyRow[]>(
        `SELECT u.id user_id,CONCAT(u.prefix,u.firstname,' ',u.lastname) fullname,
         SUM(ta.status='มาปฏิบัติงาน') work_count,SUM(ta.status='สาย') late_count,
         SUM(ta.status IN ('ลากิจ','ลาป่วย')) leave_count,SUM(ta.status='ไปราชการ') official_count,
         SUM(ta.status='ขาด') absent_count
         FROM users u LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id
           AND DATE_FORMAT(ta.attendance_date,'%Y-%m')=:month
         WHERE ${baseWhere}
         GROUP BY u.id,u.prefix,u.firstname,u.lastname ORDER BY u.firstname`,
        user.role === "teacher" ? { month, userId: user.id } : { month },
      )
    : [[] as MonthlyRow[], []];

  const count = (status: string) => daily.filter((row) => row.status === status).length;

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-[#39766b]">รายงานบุคลากร</p>
        <h2 className="mt-1 text-2xl font-semibold">การมาปฏิบัติงาน</h2>
        <p className="mt-1 text-muted-foreground">
          {view === "daily" ? formatThaiDate(date) : `เดือน ${month}`}
        </p>
      </section>

      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Button asChild className="w-full sm:w-auto" variant={view === "daily" ? "default" : "outline"}>
          <Link href={`?view=daily&date=${date}`}>รายวัน</Link>
        </Button>
        <Button asChild className="w-full sm:w-auto" variant={view === "monthly" ? "default" : "outline"}>
          <Link href={`?view=monthly&month=${month}`}>รายเดือน</Link>
        </Button>
      </div>

      <form className="grid max-w-sm gap-2 sm:grid-cols-[1fr_auto]">
        <input type="hidden" name="view" value={view} />
        <Input
          name={view === "daily" ? "date" : "month"}
          type={view === "daily" ? "date" : "month"}
          defaultValue={view === "daily" ? date : month}
        />
        <SubmitButton className="w-full" pendingText="กำลังเปิด" variant="outline">เปิดรายงาน</SubmitButton>
      </form>
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <Button asChild className="w-full sm:w-auto" variant="outline">
          <Link href={`/reports/export/staff-attendance.csv?view=${view}&date=${date}&month=${month}`}>Export Excel</Link>
        </Button>
        <Button asChild className="w-full sm:w-auto" variant="outline">
          <Link href={`/reports/print/staff-attendance?view=${view}&date=${date}&month=${month}`}>พิมพ์ / PDF</Link>
        </Button>
      </div>

      {view === "daily" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              ["ทั้งหมด", daily.length],
              ["มาทำงาน", count("มาปฏิบัติงาน")],
              ["สาย", count("สาย")],
              ["ยังไม่ลงเวลา", count("ยังไม่ลงเวลา")],
            ].map(([label, value]) => (
              <Card key={String(label)}>
                <CardContent className="p-4 sm:p-4">
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className="text-2xl font-semibold">{value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader><CardTitle>รายชื่อบุคลากร</CardTitle></CardHeader>
            <CardContent>
              <StaffDailyMobileList date={date} isAdmin={user.role === "admin"} rows={daily} />
              <div className="hidden md:block">
                <Table className="min-w-[860px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>บุคลากร</TableHead>
                      <TableHead>เข้า</TableHead>
                      <TableHead>ออก</TableHead>
                      <TableHead>สถานะ</TableHead>
                      <TableHead>ตรวจสอบ</TableHead>
                      {user.role === "admin" ? <TableHead className="w-[430px]">จัดการ</TableHead> : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {daily.map((row) => (
                      <TableRow key={row.user_id}>
                        <TableCell><Link className="font-medium hover:underline" href={`/reports/staff/people/${row.user_id}`}>{row.fullname}</Link></TableCell>
                        <TableCell>{row.time_in ?? "-"}</TableCell>
                        <TableCell>{row.time_out ?? "-"}</TableCell>
                        <TableCell><StatusBadge status={row.status} /></TableCell>
                        <TableCell><StatusBadge status={row.is_verified ? "ตรวจสอบแล้ว" : "รอตรวจสอบ"} /></TableCell>
                        {user.role === "admin" ? (
                          <TableCell className="space-y-2">
                            <StaffAttendanceEditForm date={date} row={row} />
                            {row.attendance_id ? <StaffAttendanceResetForm attendanceId={row.attendance_id} /> : null}
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardHeader><CardTitle>สรุปรายเดือน</CardTitle></CardHeader>
          <CardContent>
            <StaffMonthlyMobileList month={month} rows={monthly} />
            <div className="hidden md:block">
              <Table>
                <TableHeader><TableRow><TableHead>บุคลากร</TableHead><TableHead>มาทำงาน</TableHead><TableHead>สาย</TableHead><TableHead>ลา</TableHead><TableHead>ไปราชการ</TableHead><TableHead>ขาด</TableHead></TableRow></TableHeader>
                <TableBody>
                  {monthly.map((row) => (
                    <TableRow key={row.user_id}><TableCell><Link className="font-medium hover:underline" href={`/reports/staff/people/${row.user_id}?month=${month}`}>{row.fullname}</Link></TableCell><TableCell>{row.work_count}</TableCell><TableCell>{row.late_count}</TableCell><TableCell>{row.leave_count}</TableCell><TableCell>{row.official_count}</TableCell><TableCell>{row.absent_count}</TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function StaffDailyMobileList({
  date,
  isAdmin,
  rows,
}: {
  date: string;
  isAdmin: boolean;
  rows: DailyRow[];
}) {
  return (
    <div className="divide-y md:hidden">
      {rows.map((row) => (
        <article className="space-y-3 py-4" key={row.user_id}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Link className="block truncate font-medium hover:underline" href={`/reports/staff/people/${row.user_id}`}>
                {row.fullname}
              </Link>
              <p className="mt-1 text-sm text-muted-foreground">
                เข้า {row.time_in ?? "-"} · ออก {row.time_out ?? "-"}
              </p>
            </div>
            <StatusBadge status={row.status} />
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusBadge status={row.is_verified ? "ตรวจสอบแล้ว" : "รอตรวจสอบ"} />
          </div>
          {isAdmin ? (
            <details className="rounded-md border bg-muted/30 p-3">
              <summary className="cursor-pointer text-sm font-medium text-muted-foreground">แก้ไขเวลาหรือสถานะ</summary>
              <div className="mt-3 space-y-3">
                <StaffAttendanceEditForm date={date} row={row} stacked />
                {row.attendance_id ? <StaffAttendanceResetForm attendanceId={row.attendance_id} stacked /> : null}
              </div>
            </details>
          ) : null}
        </article>
      ))}
    </div>
  );
}

function StaffMonthlyMobileList({ month, rows }: { month: string; rows: MonthlyRow[] }) {
  return (
    <div className="divide-y md:hidden">
      {rows.map((row) => (
        <Link
          className="block py-4 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
          href={`/reports/staff/people/${row.user_id}?month=${month}`}
          key={row.user_id}
        >
          <p className="font-medium">{row.fullname}</p>
          <div className="mt-2 grid grid-cols-5 gap-2 text-center text-sm">
            <MiniCount label="มา" value={row.work_count} />
            <MiniCount label="สาย" value={row.late_count} />
            <MiniCount label="ลา" value={row.leave_count} />
            <MiniCount label="ราชการ" value={row.official_count} />
            <MiniCount label="ขาด" value={row.absent_count} />
          </div>
        </Link>
      ))}
    </div>
  );
}

function MiniCount({ label, value }: { label: string; value: number }) {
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
    <form
      action={updateTeacherAttendanceAdmin}
      className={stacked ? "grid gap-2" : "grid min-w-[520px] grid-cols-[110px_110px_150px_1fr_auto] gap-2"}
    >
      <input type="hidden" name="attendanceId" value={row.attendance_id ?? ""} />
      <input type="hidden" name="teacherId" value={row.user_id} />
      <input type="hidden" name="attendanceDate" value={date} />
      <Input aria-label="เวลาเข้า" defaultValue={row.time_in?.slice(0, 5) ?? ""} name="timeIn" type="time" />
      <Input aria-label="เวลาออก" defaultValue={row.time_out?.slice(0, 5) ?? ""} name="timeOut" type="time" />
      <Select name="status" defaultValue={row.status === "ยังไม่ลงเวลา" ? "ขาด" : row.status}>
        <option>มาปฏิบัติงาน</option><option>สาย</option><option>ลากิจ</option>
        <option>ลาป่วย</option><option>ไปราชการ</option><option>ขาด</option>
      </Select>
      <Input name="reason" required placeholder="เหตุผลที่แก้ไข" />
      <SubmitButton pendingText="..." size="sm">บันทึก</SubmitButton>
    </form>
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
    <form action={resetTeacherAttendance} className={stacked ? "grid gap-2" : "grid grid-cols-[1fr_auto] gap-2"}>
      <input type="hidden" name="attendanceId" value={attendanceId} />
      <Input name="reason" required placeholder="เหตุผลที่ต้องล้างรายการ" />
      <ConfirmSubmitButton confirmMessage="ยืนยันล้างรายการลงเวลาของบุคลากรคนนี้ใช่ไหม? ระบบจะลบข้อมูลจริงและบันทึก audit log" pendingText="กำลังล้าง" size="sm" variant="destructive">ล้างรายการ</ConfirmSubmitButton>
    </form>
  );
}
