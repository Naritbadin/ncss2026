import type { RowDataPacket } from "mysql2";

// impeccable-disable design-system-font-size: 12px is the intentional print-table size for fitting the official attendance sheet on paper.

import { PrintButton } from "@/components/print-button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSchoolProfile } from "@/lib/school-profile";
import { bangkokNow, formatThaiDate, monthRange, normalizeDateInput, normalizeMonthInput } from "@/lib/school-time";
import { activeStaffInRangeSql, activeStaffOnDateSql } from "@/lib/staff-roster";

type Props = { searchParams?: Promise<{ date?: string; month?: string; view?: string }> };
type DailyRow = RowDataPacket & { fullname: string; time_in: string | null; time_out: string | null; status: string; is_verified: number };
type MonthlyRow = RowDataPacket & { fullname: string; work_count: number; late_count: number; leave_count: number; official_count: number; absent_count: number; unknown_count: number; total_count: number };

function validDate(value?: string) {
  return normalizeDateInput(value) ?? bangkokNow().date;
}

function validMonth(value?: string) {
  return normalizeMonthInput(value) ?? bangkokNow().date.slice(0, 7);
}

export default async function StaffAttendancePrintPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const school = await getSchoolProfile();
  const params = await searchParams;
  const view = params?.view === "monthly" ? "monthly" : "daily";
  const date = validDate(params?.date);
  const month = validMonth(params?.month);
  const selectedMonthRange = monthRange(month)!;
  const activeRosterWhere = view === "daily"
    ? activeStaffOnDateSql("date")
    : activeStaffInRangeSql("monthStart", "monthEnd");
  const baseWhere = user.role === "teacher" || user.role === "trainee"
    ? "u.id=:userId"
    : `u.role IN ('teacher','admin','trainee') AND u.deleted_at IS NULL AND ${activeRosterWhere}`;
  const [rows] = view === "daily"
    ? await db.execute<DailyRow[]>(
        `SELECT CONCAT(u.prefix,u.firstname,' ',u.lastname) fullname,
                ta.time_in,ta.time_out,COALESCE(ta.status,'ยังไม่ลงเวลา') status,COALESCE(ta.is_verified,FALSE) is_verified
         FROM users u
         LEFT JOIN teachers t ON t.user_id=u.id
         LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id AND ta.attendance_date=:date
         WHERE ${baseWhere}
         ORDER BY ta.time_in IS NULL,ta.time_in,ta.id IS NULL,u.firstname,u.lastname`,
        user.role === "teacher" || user.role === "trainee" ? { date, userId: user.id } : { date },
      )
    : await db.execute<MonthlyRow[]>(
        `SELECT CONCAT(u.prefix,u.firstname,' ',u.lastname) fullname,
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
         GROUP BY u.id,u.prefix,u.firstname,u.lastname
         ORDER BY u.firstname,u.lastname`,
        user.role === "teacher" || user.role === "trainee"
          ? { monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start, userId: user.id }
          : { monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
      );

  return (
    <div className="space-y-4 bg-white text-black print:p-0">
      <style>{`@media print{.no-print{display:none!important} body{background:white!important} table{font-size:12px}}`}</style>
      <div className="no-print"><PrintButton /></div>
      <Card className="border bg-white shadow-none">
        <CardContent className="space-y-4 p-6">
          <header className="text-center">
            <p className="text-sm">{school.nameTh}</p>
            <h1 className="text-xl font-semibold">รายงานการมาปฏิบัติงานบุคลากร</h1>
            <p className="text-sm">{view === "daily" ? formatThaiDate(date) : `เดือน ${month}`}</p>
          </header>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>บุคลากร</TableHead>
                {view === "daily" ? <><TableHead>เข้า</TableHead><TableHead>ออก</TableHead><TableHead>สถานะ</TableHead><TableHead>ตรวจสอบ</TableHead></> : <><TableHead>มา</TableHead><TableHead>สาย</TableHead><TableHead>ลา</TableHead><TableHead>ราชการ</TableHead><TableHead>ขาด</TableHead><TableHead>ไม่ทราบ</TableHead><TableHead>ร้อยละ</TableHead></>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.fullname}>
                  <TableCell>{row.fullname}</TableCell>
                  {view === "daily"
                    ? <><TableCell>{(row as DailyRow).time_in ?? "-"}</TableCell><TableCell>{(row as DailyRow).time_out ?? "-"}</TableCell><TableCell>{(row as DailyRow).status}</TableCell><TableCell>{(row as DailyRow).is_verified ? "ตรวจแล้ว" : "รอตรวจ"}</TableCell></>
                    : <><TableCell>{(row as MonthlyRow).work_count}</TableCell><TableCell>{(row as MonthlyRow).late_count}</TableCell><TableCell>{(row as MonthlyRow).leave_count}</TableCell><TableCell>{(row as MonthlyRow).official_count}</TableCell><TableCell>{(row as MonthlyRow).absent_count}</TableCell><TableCell>{(row as MonthlyRow).unknown_count}</TableCell><TableCell>{monthlyRate(row as MonthlyRow)}%</TableCell></>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function monthlyRate(row: MonthlyRow) {
  const total = Number(row.total_count);
  return total ? Math.round(((Number(row.work_count) + Number(row.late_count)) / total) * 100) : 0;
}
