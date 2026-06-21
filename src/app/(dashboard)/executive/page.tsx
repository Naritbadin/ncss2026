import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { BarChart3, BriefcaseBusiness, CalendarDays, ClipboardCheck, UsersRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { bangkokNow, formatThaiDate } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type ClassroomOverview = RowDataPacket & {
  id: number;
  name: string;
  student_count: number;
  session_id: number | null;
  present_count: number;
  late_count: number;
  leave_count: number;
  absent_count: number;
};

type StaffDaily = RowDataPacket & {
  total_staff: number;
  checked_in: number;
  late_count: number;
  absent_or_missing: number;
};

type MonthTrend = RowDataPacket & {
  attendance_date: string;
  present_count: number;
  late_count: number;
  leave_count: number;
  absent_count: number;
};

function pct(value: number, total: number) {
  return total ? `${Math.round((value / total) * 100)}%` : "-";
}

function RoomsNeedActionMobileList({
  rooms,
  today,
}: {
  rooms: ClassroomOverview[];
  today: string;
}) {
  if (!rooms.length) {
    return (
      <div className="rounded-md border bg-muted px-4 py-8 text-center text-sm text-muted-foreground md:hidden">
        ทุกห้องเช็คชื่อเรียบร้อยและไม่มีประเด็นสาย/ขาด
      </div>
    );
  }

  return (
    <div className="grid gap-3 md:hidden">
      {rooms.map((room) => {
        const studentCount = Number(room.student_count);
        const recorded = Number(room.present_count) + Number(room.late_count) + Number(room.leave_count) + Number(room.absent_count);
        const unrecorded = Math.max(studentCount - recorded, 0);

        return (
          <div className="rounded-md border bg-surface p-4" key={room.id}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{room.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">นักเรียน {studentCount} คน</p>
              </div>
              <span className={room.session_id ? "rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700" : "rounded-full bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700"}>
                {room.session_id ? "เช็คแล้ว" : "ยังไม่เช็ค"}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-5 gap-2 text-center text-sm">
              <MiniStat label="มา" value={Number(room.present_count)} />
              <MiniStat label="สาย" value={Number(room.late_count)} />
              <MiniStat label="ลา" value={Number(room.leave_count)} />
              <MiniStat label="ขาด" value={Number(room.absent_count)} />
              <MiniStat label="ค้าง" value={unrecorded} />
            </div>
            <Button asChild className="mt-3 w-full" size="sm" variant="outline">
              <Link href={`/reports/attendance?view=daily&date=${today}&classroomId=${room.id}#room-detail`}>ดูห้องนี้</Link>
            </Button>
          </div>
        );
      })}
    </div>
  );
}

async function getDashboardData() {
  const today = bangkokNow().date;
  const month = today.slice(0, 7);
  const [classrooms] = await db.execute<ClassroomOverview[]>(
    `SELECT c.id,c.name,COUNT(DISTINCT se.student_id) student_count,sas.id session_id,
            COUNT(DISTINCT CASE WHEN sar.status='มาเรียน' THEN sar.id END) present_count,
            COUNT(DISTINCT CASE WHEN sar.status='สาย' THEN sar.id END) late_count,
            COUNT(DISTINCT CASE WHEN sar.status IN ('ลาป่วย','ลากิจ') THEN sar.id END) leave_count,
            COUNT(DISTINCT CASE WHEN sar.status='ขาด' THEN sar.id END) absent_count
     FROM classrooms c
     INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
     LEFT JOIN student_enrollments se ON se.classroom_id=c.id AND se.status='กำลังศึกษา'
     LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=c.id AND sas.attendance_date=:today
     LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id
     GROUP BY c.id,c.name,sas.id
     ORDER BY c.class_level,c.room`,
    { today },
  );
  const [staffRows] = await db.execute<StaffDaily[]>(
    `SELECT COUNT(DISTINCT u.id) total_staff,
            COUNT(DISTINCT CASE WHEN ta.id IS NOT NULL THEN u.id END) checked_in,
            COUNT(DISTINCT CASE WHEN ta.status='สาย' THEN u.id END) late_count,
            COUNT(DISTINCT CASE WHEN ta.id IS NULL OR ta.status='ขาด' THEN u.id END) absent_or_missing
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id AND ta.attendance_date=:today
     WHERE u.deleted_at IS NULL
       AND u.role IN ('teacher','admin')
       AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'`,
    { today },
  );
  const [monthTrend] = await db.execute<MonthTrend[]>(
    `SELECT DATE_FORMAT(sas.attendance_date,'%Y-%m-%d') attendance_date,
            COUNT(CASE WHEN sar.status='มาเรียน' THEN 1 END) present_count,
            COUNT(CASE WHEN sar.status='สาย' THEN 1 END) late_count,
            COUNT(CASE WHEN sar.status IN ('ลาป่วย','ลากิจ') THEN 1 END) leave_count,
            COUNT(CASE WHEN sar.status='ขาด' THEN 1 END) absent_count
     FROM student_attendance_sessions sas
     INNER JOIN student_attendance_records sar ON sar.session_id=sas.id
     WHERE DATE_FORMAT(sas.attendance_date,'%Y-%m')=:month
     GROUP BY sas.attendance_date
     ORDER BY sas.attendance_date DESC
     LIMIT 10`,
    { month },
  );

  const totalStudents = classrooms.reduce((sum, room) => sum + Number(room.student_count), 0);
  const checkedRooms = classrooms.filter((room) => Boolean(room.session_id)).length;
  const present = classrooms.reduce((sum, room) => sum + Number(room.present_count), 0);
  const late = classrooms.reduce((sum, room) => sum + Number(room.late_count), 0);
  const leave = classrooms.reduce((sum, room) => sum + Number(room.leave_count), 0);
  const absent = classrooms.reduce((sum, room) => sum + Number(room.absent_count), 0);
  const recorded = present + late + leave + absent;
  const unrecorded = Math.max(totalStudents - recorded, 0);
  const staff = staffRows[0] ?? { absent_or_missing: 0, checked_in: 0, late_count: 0, total_staff: 0 };

  return {
    classrooms,
    month,
    monthTrend,
    stats: { absent, checkedRooms, late, leave, present, recorded, totalRooms: classrooms.length, totalStudents, unrecorded },
    staff,
    today,
  };
}

export default async function ExecutiveDashboardPage() {
  await requireRole(["admin", "executive"]);
  const { classrooms, month, monthTrend, staff, stats, today } = await getDashboardData();
  const roomsNeedAction = classrooms.filter((room) => !room.session_id || Number(room.absent_count) > 0 || Number(room.late_count) > 0);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-[#39766b]">ผู้บริหาร</p>
          <h2 className="mt-1 text-2xl font-semibold">Dashboard ภาพรวมโรงเรียน</h2>
          <p className="mt-1 text-sm text-muted-foreground">{formatThaiDate(today)} · เดือน {month}</p>
        </div>
        <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-2">
          <Button asChild className="w-full" variant="outline"><Link href={`/reports/attendance?view=daily&date=${today}`}>รายงานนักเรียน</Link></Button>
          <Button asChild className="w-full" variant="outline"><Link href={`/reports/staff?view=daily&date=${today}`}>รายงานบุคลากร</Link></Button>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-4">
        <MetricCard icon={UsersRound} label="นักเรียนทั้งหมด" value={stats.totalStudents} detail={`บันทึกแล้ว ${stats.recorded} คน`} />
        <MetricCard icon={ClipboardCheck} label="ห้องที่เช็คแล้ว" value={`${stats.checkedRooms}/${stats.totalRooms}`} detail={`ยังไม่เช็ค ${Math.max(stats.totalRooms - stats.checkedRooms, 0)} ห้อง`} />
        <MetricCard icon={BarChart3} label="มาเรียน/สาย" value={`${stats.present + stats.late}`} detail={`คิดเป็น ${pct(stats.present + stats.late, stats.recorded)}`} />
        <MetricCard icon={BriefcaseBusiness} label="บุคลากรลงเวลา" value={`${Number(staff.checked_in)}/${Number(staff.total_staff)}`} detail={`สาย ${Number(staff.late_count)} · ยังไม่ลง/ขาด ${Number(staff.absent_or_missing)}`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <Card>
          <CardHeader>
            <CardTitle>ภาพรวมรายห้องวันนี้</CardTitle>
            <CardDescription>แสดงเฉพาะห้องที่ยังไม่เช็คชื่อ หรือมีสาย/ขาด เพื่อให้ผู้บริหารติดตามได้เร็ว</CardDescription>
          </CardHeader>
          <CardContent>
            <RoomsNeedActionMobileList rooms={roomsNeedAction} today={today} />
            <div className="hidden overflow-x-auto rounded-md border md:block">
            <Table className="min-w-[820px]">
              <TableHeader>
                <TableRow>
                  <TableHead>ห้อง</TableHead>
                  <TableHead>นักเรียน</TableHead>
                  <TableHead>มา</TableHead>
                  <TableHead>สาย</TableHead>
                  <TableHead>ลา</TableHead>
                  <TableHead>ขาด</TableHead>
                  <TableHead>ยังไม่บันทึก</TableHead>
                  <TableHead>เปิด</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roomsNeedAction.map((room) => {
                  const studentCount = Number(room.student_count);
                  const recorded = Number(room.present_count) + Number(room.late_count) + Number(room.leave_count) + Number(room.absent_count);
                  return (
                    <TableRow key={room.id}>
                      <TableCell className="font-medium">{room.name}</TableCell>
                      <TableCell>{studentCount}</TableCell>
                      <TableCell>{Number(room.present_count)}</TableCell>
                      <TableCell>{Number(room.late_count)}</TableCell>
                      <TableCell>{Number(room.leave_count)}</TableCell>
                      <TableCell>{Number(room.absent_count)}</TableCell>
                      <TableCell>{Math.max(studentCount - recorded, 0)}</TableCell>
                      <TableCell><Button asChild size="sm" variant="outline"><Link href={`/reports/attendance?view=daily&date=${today}&classroomId=${room.id}#room-detail`}>ดูห้อง</Link></Button></TableCell>
                    </TableRow>
                  );
                })}
                {!roomsNeedAction.length ? (
                  <TableRow><TableCell className="py-8 text-center text-muted-foreground" colSpan={8}>ทุกห้องเช็คชื่อเรียบร้อยและไม่มีประเด็นสาย/ขาด</TableCell></TableRow>
                ) : null}
              </TableBody>
            </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5" />แนวโน้ม 10 วันล่าสุด</CardTitle>
            <CardDescription>จากรอบเช็คชื่อที่บันทึกในเดือนนี้</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {monthTrend.map((day) => {
                const total = Number(day.present_count) + Number(day.late_count) + Number(day.leave_count) + Number(day.absent_count);
                return (
                  <div key={day.attendance_date} className="rounded-md border bg-white p-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-medium">{day.attendance_date}</p>
                      <p className="text-sm text-muted-foreground">{total} รายการ</p>
                    </div>
                    <div className="mt-2 grid grid-cols-4 gap-2 text-center text-xs">
                      <MiniStat label="มา" value={Number(day.present_count)} />
                      <MiniStat label="สาย" value={Number(day.late_count)} />
                      <MiniStat label="ลา" value={Number(day.leave_count)} />
                      <MiniStat label="ขาด" value={Number(day.absent_count)} />
                    </div>
                  </div>
                );
              })}
              {!monthTrend.length ? <p className="text-sm text-muted-foreground">ยังไม่มีข้อมูลเช็คชื่อในเดือนนี้</p> : null}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function MetricCard({
  detail,
  icon: Icon,
  label,
  value,
}: {
  detail: string;
  icon: React.ElementType;
  label: string;
  value: number | string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 pt-5 sm:pt-6">
        <Icon className="h-9 w-9 text-[#39766b]" />
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tabular-nums">{value}</p>
          <p className="text-xs text-muted-foreground">{detail}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-muted px-2 py-1">
      <p className="font-semibold tabular-nums">{value}</p>
      <p className="text-muted-foreground">{label}</p>
    </div>
  );
}
