import Link from "next/link";
import type { RowDataPacket } from "mysql2";

import { updateTeacherAttendanceAdmin } from "@/actions/attendance";
import { resetTeacherAttendance } from "@/actions/attendance-reset";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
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

      <div className="flex gap-2">
        <Button asChild variant={view === "daily" ? "default" : "outline"}>
          <Link href={`?view=daily&date=${date}`}>รายวัน</Link>
        </Button>
        <Button asChild variant={view === "monthly" ? "default" : "outline"}>
          <Link href={`?view=monthly&month=${month}`}>รายเดือน</Link>
        </Button>
      </div>

      <form className="flex max-w-sm gap-2">
        <input type="hidden" name="view" value={view} />
        <Input
          name={view === "daily" ? "date" : "month"}
          type={view === "daily" ? "date" : "month"}
          defaultValue={view === "daily" ? date : month}
        />
        <SubmitButton pendingText="กำลังเปิด" variant="outline">เปิดรายงาน</SubmitButton>
      </form>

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
                      <TableCell>{row.status}</TableCell>
                      <TableCell>{row.is_verified ? "ตรวจสอบแล้ว" : "รอตรวจสอบ"}</TableCell>
                      {user.role === "admin" ? (
                        <TableCell className="space-y-2">
                          <form action={updateTeacherAttendanceAdmin} className="grid min-w-[520px] grid-cols-[110px_110px_150px_1fr_auto] gap-2">
                            <input type="hidden" name="attendanceId" value={row.attendance_id ?? ""} />
                            <input type="hidden" name="teacherId" value={row.user_id} />
                            <input type="hidden" name="attendanceDate" value={date} />
                            <Input aria-label="เวลาเข้า" defaultValue={row.time_in?.slice(0,5) ?? ""} name="timeIn" type="time" />
                            <Input aria-label="เวลาออก" defaultValue={row.time_out?.slice(0,5) ?? ""} name="timeOut" type="time" />
                            <Select name="status" defaultValue={row.status === "ยังไม่ลงเวลา" ? "ขาด" : row.status}>
                              <option>มาปฏิบัติงาน</option><option>สาย</option><option>ลากิจ</option>
                              <option>ลาป่วย</option><option>ไปราชการ</option><option>ขาด</option>
                            </Select>
                            <Input name="reason" required placeholder="เหตุผลที่แก้ไข" />
                            <SubmitButton pendingText="..." size="sm">บันทึก</SubmitButton>
                          </form>
                          {row.attendance_id ? (
                            <form action={resetTeacherAttendance} className="grid grid-cols-[1fr_auto] gap-2">
                              <input type="hidden" name="attendanceId" value={row.attendance_id} />
                              <Input name="reason" required placeholder="เหตุผลที่ต้องล้างรายการ" />
                              <SubmitButton pendingText="กำลังล้าง" size="sm" variant="destructive">ล้างรายการ</SubmitButton>
                            </form>
                          ) : null}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardHeader><CardTitle>สรุปรายเดือน</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader><TableRow><TableHead>บุคลากร</TableHead><TableHead>มาทำงาน</TableHead><TableHead>สาย</TableHead><TableHead>ลา</TableHead><TableHead>ไปราชการ</TableHead><TableHead>ขาด</TableHead></TableRow></TableHeader>
              <TableBody>
                {monthly.map((row) => (
                  <TableRow key={row.user_id}><TableCell><Link className="font-medium hover:underline" href={`/reports/staff/people/${row.user_id}?month=${month}`}>{row.fullname}</Link></TableCell><TableCell>{row.work_count}</TableCell><TableCell>{row.late_count}</TableCell><TableCell>{row.leave_count}</TableCell><TableCell>{row.official_count}</TableCell><TableCell>{row.absent_count}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
