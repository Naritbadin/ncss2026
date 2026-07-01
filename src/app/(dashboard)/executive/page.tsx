import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  BarChart3,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  UsersRound,
} from "lucide-react";

import {
  ExecutiveRoomChart,
  ExecutiveTrendChart,
  type ExecutiveRoomChartItem,
  type ExecutiveTrendChartItem,
} from "@/components/executive-dashboard-charts";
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
import { bangkokNow, formatThaiDate, monthRange } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type ClassroomOverview = RowDataPacket & {
  absent_count: number;
  id: number;
  late_count: number;
  leave_count: number;
  name: string;
  present_count: number;
  session_id: number | null;
  student_count: number;
};

type StaffDaily = RowDataPacket & {
  absent_or_missing: number;
  checked_in: number;
  late_count: number;
  total_staff: number;
};

type StaffIssue = RowDataPacket & {
  employee_code: string;
  fullname: string;
  status: string;
  time_in: string | null;
  user_id: number;
};

type MonthTrend = RowDataPacket & {
  absent_count: number;
  attendance_date: string;
  late_count: number;
  leave_count: number;
  present_count: number;
};

type CalendarEvent = RowDataPacket & {
  event_type: string;
  id: number;
  location: string | null;
  title: string;
};

function pct(value: number, total: number) {
  return total ? `${Math.round((value / total) * 100)}%` : "-";
}

function compactNumber(value: number) {
  return Number(value).toLocaleString("th-TH");
}

function roomRecordedCount(room: ClassroomOverview) {
  return Number(room.present_count) + Number(room.late_count) + Number(room.leave_count) + Number(room.absent_count);
}

function roomUnrecordedCount(room: ClassroomOverview) {
  return Math.max(Number(room.student_count) - roomRecordedCount(room), 0);
}

async function getDashboardData() {
  const today = bangkokNow().date;
  const month = today.slice(0, 7);
  const selectedMonthRange = monthRange(month)!;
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
     GROUP BY c.id,c.name,sas.id,c.class_level,c.room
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
       AND u.role IN ('teacher','admin','executive')
       AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'`,
    { today },
  );
  const [staffIssues] = await db.execute<StaffIssue[]>(
    `SELECT u.id user_id,CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) fullname,
            COALESCE(t.employee_code,u.username) employee_code,
            ta.time_in,COALESCE(ta.status,'ยังไม่ลงเวลา') status
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id AND ta.attendance_date=:today
     WHERE u.deleted_at IS NULL
       AND u.role IN ('teacher','admin','executive')
       AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
       AND (ta.id IS NULL OR ta.status IN ('สาย','ขาด'))
     ORDER BY FIELD(COALESCE(ta.status,'ยังไม่ลงเวลา'),'ยังไม่ลงเวลา','ขาด','สาย'),u.firstname
     LIMIT 8`,
    { today },
  );
  const [monthTrendRows] = await db.execute<MonthTrend[]>(
    `SELECT DATE_FORMAT(sas.attendance_date,'%Y-%m-%d') attendance_date,
            COUNT(CASE WHEN sar.status='มาเรียน' THEN 1 END) present_count,
            COUNT(CASE WHEN sar.status='สาย' THEN 1 END) late_count,
            COUNT(CASE WHEN sar.status IN ('ลาป่วย','ลากิจ') THEN 1 END) leave_count,
            COUNT(CASE WHEN sar.status='ขาด' THEN 1 END) absent_count
     FROM student_attendance_sessions sas
     INNER JOIN student_attendance_records sar ON sar.session_id=sas.id
     WHERE sas.attendance_date >= :monthStart
       AND sas.attendance_date < :monthEnd
     GROUP BY sas.attendance_date
     ORDER BY sas.attendance_date DESC
     LIMIT 10`,
    { monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
  );
  const [events] = await db.execute<CalendarEvent[]>(
    `SELECT id,title,location,event_type
     FROM school_calendar_events
     WHERE event_date<=:today AND COALESCE(end_date,event_date)>=:today
     ORDER BY start_time IS NULL,start_time,title
     LIMIT 5`,
    { today },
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

  const roomChart: ExecutiveRoomChartItem[] = classrooms.map((room) => ({
    absent: Number(room.absent_count),
    late: Number(room.late_count),
    name: room.name,
    present: Number(room.present_count),
    total: Number(room.student_count),
    unrecorded: roomUnrecordedCount(room),
  }));
  const trendChart: ExecutiveTrendChartItem[] = [...monthTrendRows].reverse().map((day) => ({
    absent: Number(day.absent_count),
    date: day.attendance_date.slice(5),
    late: Number(day.late_count),
    present: Number(day.present_count),
  }));

  return {
    classrooms,
    events,
    month,
    roomChart,
    staff,
    staffIssues,
    stats: { absent, checkedRooms, late, leave, present, recorded, totalRooms: classrooms.length, totalStudents, unrecorded },
    today,
    trendChart,
  };
}

export default async function ExecutiveDashboardPage() {
  await requireRole(["admin", "executive"]);
  const { classrooms, events, month, roomChart, staff, staffIssues, stats, today, trendChart } = await getDashboardData();
  const uncheckedRooms = Math.max(stats.totalRooms - stats.checkedRooms, 0);
  const roomsNeedAction = classrooms.filter((room) => !room.session_id || Number(room.absent_count) > 0 || Number(room.late_count) > 0);
  const attentionCount = uncheckedRooms + stats.absent + Number(staff.absent_or_missing);
  const dayHealth = attentionCount === 0 ? "เรียบร้อย" : attentionCount <= 5 ? "ควรติดตาม" : "ต้องเร่งติดตาม";

  return (
    <div className="space-y-6">
      <section className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="text-sm font-medium text-brand">ผู้บริหาร</p>
          <h2 className="mt-1 text-2xl font-semibold">Dashboard ภาพรวมโรงเรียน</h2>
          <p className="mt-1 text-sm text-muted-foreground">{formatThaiDate(today)} · เดือน {month}</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button asChild className="w-full" variant="outline">
            <Link href={`/reports/attendance?view=daily&date=${today}`}>รายงานนักเรียน</Link>
          </Button>
          <Button asChild className="w-full" variant="outline">
            <Link href={`/reports/staff?view=daily&date=${today}`}>รายงานบุคลากร</Link>
          </Button>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
        <Card className="border-brand-border bg-white">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {attentionCount === 0 ? <CheckCircle2 className="h-5 w-5 text-brand" /> : <AlertTriangle className="h-5 w-5 text-amber-700" />}
              เริ่มใช้งานวันนี้: {dayHealth}
            </CardTitle>
            <CardDescription>สรุปเฉพาะเรื่องที่ผู้บริหารควรเห็นก่อนเปิดรายงานละเอียด</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <AttentionTile label="ห้องยังไม่เช็คชื่อ" tone={uncheckedRooms ? "warning" : "good"} value={uncheckedRooms} />
            <AttentionTile label="นักเรียนขาด" tone={stats.absent ? "danger" : "good"} value={stats.absent} />
            <AttentionTile label="บุคลากรยังไม่ลง/ขาด" tone={Number(staff.absent_or_missing) ? "danger" : "good"} value={Number(staff.absent_or_missing)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>งานวันนี้ในปฏิทินโรงเรียน</CardTitle>
            <CardDescription>ใช้ดูบริบทของตัวเลข เช่น กิจกรรมพิเศษหรือวันงานโรงเรียน</CardDescription>
          </CardHeader>
          <CardContent>
            {events.length ? (
              <div className="grid gap-2">
                {events.map((event) => (
                  <div className="flex items-start justify-between gap-3 rounded-md border bg-muted/30 px-3 py-2" key={event.id}>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{event.title}</p>
                      <p className="text-sm text-muted-foreground">{event.location ?? "ไม่ระบุสถานที่"}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-white px-2 py-1 text-xs text-muted-foreground">{event.event_type}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-md border bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
                วันนี้ยังไม่มีกิจกรรมในปฏิทิน
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard icon={UsersRound} label="นักเรียนทั้งหมด" value={compactNumber(stats.totalStudents)} detail={`บันทึกแล้ว ${compactNumber(stats.recorded)} คน`} />
        <MetricCard icon={ClipboardCheck} label="ห้องที่เช็คแล้ว" value={`${stats.checkedRooms}/${stats.totalRooms}`} detail={`ยังไม่เช็ค ${uncheckedRooms} ห้อง`} />
        <MetricCard icon={BarChart3} label="มาเรียน/สาย" value={compactNumber(stats.present + stats.late)} detail={`คิดเป็น ${pct(stats.present + stats.late, stats.recorded)}`} />
        <MetricCard icon={BriefcaseBusiness} label="บุคลากรลงเวลา" value={`${Number(staff.checked_in)}/${Number(staff.total_staff)}`} detail={`สาย ${Number(staff.late_count)} · ยังไม่ลง/ขาด ${Number(staff.absent_or_missing)}`} />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <CardHeader>
            <CardTitle>แผนภาพห้องที่ต้องติดตาม</CardTitle>
            <CardDescription>เปอร์เซ็นต์รวมของ ขาด + สาย + ยังไม่บันทึก ในแต่ละห้อง</CardDescription>
          </CardHeader>
          <CardContent>
            <ExecutiveRoomChart data={roomChart} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5" />แนวโน้ม 10 วันล่าสุด</CardTitle>
            <CardDescription>แนวโน้มมาเรียน สาย และขาด จากข้อมูลที่บันทึกในเดือนนี้</CardDescription>
          </CardHeader>
          <CardContent>
            <ExecutiveTrendChart data={trendChart} />
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <Card>
          <CardHeader>
            <CardTitle>รายการห้องที่ควรติดตามวันนี้</CardTitle>
            <CardDescription>แสดงเฉพาะห้องที่ยังไม่เช็คชื่อ หรือมีนักเรียนสาย/ขาด</CardDescription>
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
                  {roomsNeedAction.map((room) => (
                    <TableRow key={room.id}>
                      <TableCell className="font-medium">{room.name}</TableCell>
                      <TableCell>{Number(room.student_count)}</TableCell>
                      <TableCell>{Number(room.present_count)}</TableCell>
                      <TableCell>{Number(room.late_count)}</TableCell>
                      <TableCell>{Number(room.leave_count)}</TableCell>
                      <TableCell>{Number(room.absent_count)}</TableCell>
                      <TableCell>{roomUnrecordedCount(room)}</TableCell>
                      <TableCell>
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/reports/attendance?view=daily&date=${today}&classroomId=${room.id}#room-detail`}>ดูห้อง</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!roomsNeedAction.length ? (
                    <TableRow>
                      <TableCell className="py-8 text-center text-muted-foreground" colSpan={8}>
                        ทุกห้องเช็คชื่อเรียบร้อยและไม่มีประเด็นสาย/ขาด
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>บุคลากรที่ควรติดตาม</CardTitle>
            <CardDescription>แสดงเฉพาะคนที่ยังไม่ลงเวลา สาย หรือขาด</CardDescription>
          </CardHeader>
          <CardContent>
            {staffIssues.length ? (
              <div className="divide-y rounded-md border">
                {staffIssues.map((person) => (
                  <Link
                    className="flex items-start justify-between gap-3 p-3 transition-colors hover:bg-muted"
                    href={`/reports/staff/people/${person.user_id}`}
                    key={person.user_id}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{person.fullname}</p>
                      <p className="text-sm text-muted-foreground">{person.employee_code} · เข้า {person.time_in ?? "-"}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">{person.status}</span>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-md border bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
                ไม่พบบุคลากรที่ต้องติดตามในวันนี้
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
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
      {rooms.map((room) => (
        <div className="rounded-md border bg-surface p-4" key={room.id}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{room.name}</p>
              <p className="mt-1 text-sm text-muted-foreground">นักเรียน {Number(room.student_count)} คน</p>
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
            <MiniStat label="ค้าง" value={roomUnrecordedCount(room)} />
          </div>
          <Button asChild className="mt-3 w-full" size="sm" variant="outline">
            <Link href={`/reports/attendance?view=daily&date=${today}&classroomId=${room.id}#room-detail`}>ดูห้องนี้</Link>
          </Button>
        </div>
      ))}
    </div>
  );
}

function AttentionTile({
  label,
  tone,
  value,
}: {
  label: string;
  tone: "danger" | "good" | "warning";
  value: number;
}) {
  const toneClass = {
    danger: "border-red-200 bg-red-50 text-red-800",
    good: "border-emerald-200 bg-emerald-50 text-emerald-800",
    warning: "border-amber-200 bg-amber-50 text-amber-800",
  }[tone];

  return (
    <div className={`rounded-md border px-4 py-3 ${toneClass}`}>
      <p className="text-sm font-medium">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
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
  icon: LucideIcon;
  label: string;
  value: number | string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 pt-5 sm:pt-6">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tabular-nums">{value}</p>
          <p className="truncate text-xs text-muted-foreground">{detail}</p>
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
