import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  School,
  type LucideIcon,
  UserRoundX,
  UsersRound,
} from "lucide-react";

import {
  ExecutiveRoomChart,
  ExecutiveTrendChart,
  type ExecutiveRoomChartItem,
  type ExecutiveTrendChartItem,
} from "@/components/executive-dashboard-charts";
import { DailyOperationsOverview, type DashboardStaffSignal } from "@/components/daily-operations-overview";
import { WorkHomePanel } from "@/components/work-home-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  executiveDayState,
  filterStaffDailyRows,
  sortAttendanceRooms,
  roomUnrecordedCount,
} from "@/lib/attendance-dashboard";
import { bangkokNow, formatThaiDate, monthRange } from "@/lib/school-time";
import { activeStaffOnDateSql } from "@/lib/staff-roster";
import { getWorkItems } from "@/lib/work-management-data";

export const dynamic = "force-dynamic";

type ClassroomOverview = RowDataPacket & {
  absent_count: number;
  authorized_late_count: number;
  class_level: string;
  id: number;
  late_count: number;
  leave_count: number;
  name: string;
  present_count: number;
  room: number;
  session_id: number | null;
  student_count: number;
};

type StaffDaily = RowDataPacket & {
  absent_or_missing: number;
  checked_in: number;
  late_count: number;
  total_staff: number;
};

type StaffPerson = RowDataPacket & DashboardStaffSignal;

type MonthTrend = RowDataPacket & {
  absent_count: number;
  attendance_date: string;
  authorized_late_count: number;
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

async function getDashboardData() {
  const today = bangkokNow().date;
  const month = today.slice(0, 7);
  const selectedMonthRange = monthRange(month)!;
  const [classrooms] = await db.execute<ClassroomOverview[]>(
    `SELECT c.id,c.name,c.class_level,c.room,COUNT(DISTINCT se.student_id) student_count,sas.id session_id,
            COUNT(DISTINCT CASE WHEN sar.status IN ('มาเรียน','กิจกรรม') THEN sar.id END) present_count,
            COUNT(DISTINCT CASE WHEN sar.status='ขออนุญาตเข้าสาย' THEN sar.id END) authorized_late_count,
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
       AND u.role IN ('teacher','admin','trainee')
       AND ${activeStaffOnDateSql("today")}`,
    { today },
  );
  const [staffPeople] = await db.execute<StaffPerson[]>(
    `SELECT u.id user_id,CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) fullname,
            COALESCE(t.employee_code,u.username) employee_code,
            ta.id attendance_id,ta.time_in,ta.time_out,
            COALESCE(ta.status,'ยังไม่ลงเวลา') status,COALESCE(ta.is_verified,FALSE) is_verified
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id AND ta.attendance_date=:today
     WHERE u.deleted_at IS NULL
       AND u.role IN ('teacher','admin','trainee')
       AND ${activeStaffOnDateSql("today")}
     ORDER BY ta.time_in IS NULL,ta.time_in,ta.id IS NULL,u.firstname,u.lastname`,
    { today },
  );
  const [monthTrendRows] = await db.execute<MonthTrend[]>(
    `SELECT DATE_FORMAT(sas.attendance_date,'%Y-%m-%d') attendance_date,
            COUNT(CASE WHEN sar.status IN ('มาเรียน','กิจกรรม') THEN 1 END) present_count,
            COUNT(CASE WHEN sar.status='ขออนุญาตเข้าสาย' THEN 1 END) authorized_late_count,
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
  const authorizedLate = classrooms.reduce((sum, room) => sum + Number(room.authorized_late_count), 0);
  const late = classrooms.reduce((sum, room) => sum + Number(room.late_count), 0);
  const leave = classrooms.reduce((sum, room) => sum + Number(room.leave_count), 0);
  const absent = classrooms.reduce((sum, room) => sum + Number(room.absent_count), 0);
  const recorded = present + authorizedLate + late + leave + absent;
  const unrecorded = Math.max(totalStudents - recorded, 0);
  const staff = staffRows[0] ?? { absent_or_missing: 0, checked_in: 0, late_count: 0, total_staff: 0 };

  const roomChart: ExecutiveRoomChartItem[] = sortAttendanceRooms(classrooms).map((room) => ({
    absent: Number(room.absent_count),
    authorizedLate: Number(room.authorized_late_count),
    late: Number(room.late_count),
    name: room.name,
    present: Number(room.present_count),
    total: Number(room.student_count),
    unrecorded: roomUnrecordedCount(room),
  }));
  const trendChart: ExecutiveTrendChartItem[] = [...monthTrendRows].reverse().map((day) => ({
    absent: Number(day.absent_count),
    authorizedLate: Number(day.authorized_late_count),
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
    staffPeople,
    stats: { absent, authorizedLate, checkedRooms, late, leave, present, recorded, totalRooms: classrooms.length, totalStudents, unrecorded },
    today,
    trendChart,
  };
}

export default async function ExecutiveDashboardPage() {
  const user = await requireRole(["admin", "executive"]);
  const [{ classrooms, events, month, roomChart, staff, staffPeople, stats, today, trendChart }, schoolWork] = await Promise.all([
    getDashboardData(),
    getWorkItems({ actorId: user.id, filters: { assigneeId: null, endDate: null, groupId: null, q: "", startDate: null, status: "all", year: null }, role: user.role }),
  ]);
  const uncheckedRooms = Math.max(stats.totalRooms - stats.checkedRooms, 0);
  const allRoomsNeedAction = sortAttendanceRooms(
    classrooms.filter((room) => !room.session_id || Number(room.absent_count) > 0 || Number(room.late_count) > 0 || roomUnrecordedCount(room) > 0),
  );
  const roomsNeedAction = allRoomsNeedAction.slice(0, 6);
  const staffIssues = filterStaffDailyRows(staffPeople, "attention").slice(0, 5);
  const dayState = executiveDayState({
    absent: stats.absent,
    late: stats.late,
    staffAbsentOrMissing: Number(staff.absent_or_missing),
    uncheckedRooms,
  });
  const summaryTone = {
    danger: "bg-rose-100 text-rose-900",
    good: "bg-emerald-100 text-emerald-900",
    warning: "bg-amber-100 text-amber-900",
  }[dayState.tone];
  const SummaryIcon = dayState.tone === "good" ? CheckCircle2 : AlertTriangle;

  return (
    <div className="campus-home">
      <PageHeader
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/reports/attendance?view=daily&date=${today}`}>รายงานนักเรียน</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/reports/staff?view=daily&date=${today}`}>รายงานบุคลากร</Link>
            </Button>
          </>
        }
        description={
          <span className="inline-flex items-center gap-2">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            {formatThaiDate(today)} · ข้อมูลจากรอบเช็กชื่อและการลงเวลาของวันนี้
          </span>
        }
        title="สถานการณ์โรงเรียนวันนี้"
      />

      <dl className="campus-summary" aria-label="ความคืบหน้าวันนี้">
        <div><dt>ห้องเช็กชื่อแล้ว</dt><dd>{stats.checkedRooms} <span className="text-sm font-normal text-muted-foreground">/ {stats.totalRooms} ห้อง</span></dd></div>
        <div><dt>มีผลเช็กชื่อแล้ว</dt><dd>{stats.recorded} <span className="text-sm font-normal text-muted-foreground">/ {stats.totalStudents} คน</span></dd></div>
        <div><dt>บุคลากรลงข้อมูลแล้ว</dt><dd>{Number(staff.checked_in)} <span className="text-sm font-normal text-muted-foreground">/ {Number(staff.total_staff)} คน</span></dd></div>
        <div><dt>นักเรียนขาด / สาย</dt><dd>{stats.absent} / {stats.late} <span className="text-sm font-normal text-muted-foreground">คน</span></dd></div>
      </dl>

      <DailyOperationsOverview date={today} rooms={classrooms} staff={staffPeople} />

      <WorkHomePanel items={schoolWork} />
      <details className="campus-disclosure">
        <summary>รายละเอียดที่ต้องติดตาม · {dayState.label}</summary>
        <div className="campus-disclosure-body space-y-6">
      <section className="panel-surface overflow-hidden rounded-xl text-card-foreground" aria-labelledby="executive-alert-title">
        <div className="grid lg:grid-cols-[minmax(18rem,0.78fr)_minmax(0,1.22fr)]">
          <div className="flex min-h-full flex-col justify-between bg-brand-soft/60 p-5 sm:p-7 lg:p-8">
            <div>
              <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium ${summaryTone}`}>
              <SummaryIcon className="h-5 w-5" aria-hidden="true" />
              สถานการณ์วันนี้
              </div>
              <h2 className="mt-5 max-w-xl text-3xl font-semibold leading-tight sm:text-4xl" id="executive-alert-title">{dayState.label}</h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
                {dayState.activeSignals
                  ? `พบ ${dayState.activeSignals} กลุ่มงานที่ควรเปิดตรวจสอบก่อนดูรายงานภาพรวม`
                  : "ไม่พบห้อง นักเรียน หรือบุคลากรที่ต้องติดตามจากข้อมูลที่บันทึกวันนี้"}
              </p>
            </div>
            <dl className="mt-8 grid grid-cols-3 gap-3 border-t border-brand-border pt-5">
              <SummaryStat label="ห้องเช็กแล้ว" value={pct(stats.checkedRooms, stats.totalRooms)} />
              <SummaryStat label={`มีผล · ขอเข้าสาย ${stats.authorizedLate}`} value={pct(stats.recorded, stats.totalStudents)} />
              <SummaryStat label="บุคลากรลงเวลา" value={pct(Number(staff.checked_in), Number(staff.total_staff))} />
            </dl>
          </div>
          <nav className="grid gap-px bg-border text-card-foreground sm:grid-cols-2" aria-label="เปิดรายการที่ต้องติดตามวันนี้">
            <ActionSignalLink
              action="เปิดภาพรวม"
              detail={`${stats.checkedRooms}/${stats.totalRooms} ห้องเช็กแล้ว`}
              href={`/reports/attendance?view=daily&date=${today}#school-overview`}
              icon={School}
              label="ห้องยังไม่เช็กชื่อ"
              tone={uncheckedRooms ? "warning" : "good"}
              unit="ห้อง"
              value={uncheckedRooms}
            />
            <ActionSignalLink
              action="เปิดรายชื่อ"
              detail="จากรอบเช็กชื่อวันนี้"
              href={`/reports/attendance/absent?date=${today}`}
              icon={UserRoundX}
              label="นักเรียนขาด"
              tone={stats.absent ? "danger" : "good"}
              unit="คน"
              value={stats.absent}
            />
            <ActionSignalLink
              action="เปิดรายชื่อ"
              detail="จากรอบเช็กชื่อวันนี้"
              href={`/reports/attendance/absent?date=${today}`}
              icon={Clock3}
              label="นักเรียนสาย"
              tone={stats.late ? "warning" : "good"}
              unit="คน"
              value={stats.late}
            />
            <ActionSignalLink
              action="เปิดรายงานบุคลากร"
              detail={`สาย ${Number(staff.late_count)} คน`}
              href={`/reports/staff?view=daily&date=${today}`}
              icon={UsersRound}
              label="ยังไม่ลงเวลา / ขาด"
              tone={Number(staff.absent_or_missing) ? "danger" : "good"}
              unit="คน"
              value={Number(staff.absent_or_missing)}
            />
          </nav>
        </div>
      </section>

      <section className="grid gap-8 xl:grid-cols-[minmax(0,1.35fr)_minmax(19rem,0.65fr)]">
        <section className="space-y-4" aria-labelledby="rooms-follow-up-title">
          <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex min-h-11 min-w-11 items-center justify-center rounded-lg bg-brand-soft px-2 text-lg font-semibold tabular-nums text-brand-foreground" aria-hidden="true">
                {compactNumber(allRoomsNeedAction.length)}
              </span>
              <div>
                <h2 className="text-xl font-semibold" id="rooms-follow-up-title">ห้องที่ต้องติดตามตามลำดับชั้น</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  เรียงระดับชั้น ม.1 ถึง ม.6 และเลขห้องจากน้อยไปมาก
                </p>
              </div>
            </div>
            <Button asChild className="self-start" variant="outline">
              <Link href={`/reports/attendance?view=daily&date=${today}`}>ดูรายงานทั้งหมด</Link>
            </Button>
          </header>
          <RoomsPriorityList rooms={roomsNeedAction} today={today} />
          {allRoomsNeedAction.length > roomsNeedAction.length ? (
            <p className="text-sm text-muted-foreground">แสดง 6 จาก {allRoomsNeedAction.length} ห้อง เปิดรายงานทั้งหมดเพื่อดูรายการที่เหลือ</p>
          ) : null}
        </section>

        <div className="space-y-6">
          <StaffFollowUp people={staffIssues} today={today} />
          <TodayEvents events={events} />
        </div>
      </section>

        </div>
      </details>
      <details className="campus-disclosure">
        <summary>กราฟรายห้องและแนวโน้มการมาเรียน</summary>
        <div className="campus-disclosure-body">
      <section className="space-y-4" aria-labelledby="executive-insights-title">
        <header>
          <h2 className="text-xl font-semibold" id="executive-insights-title">บริบทและแนวโน้ม</h2>
          <p className="mt-1 text-sm text-muted-foreground">ใช้ตรวจความต่อเนื่องหลังจัดการรายการเร่งด่วนแล้ว · เดือน {month}</p>
        </header>
        <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <Card className="overflow-hidden">
            <CardHeader className="border-b bg-surface-strong">
              <CardTitle>สถานะการมาเรียนทุกห้อง</CardTitle>
              <CardDescription>เรียงระดับชั้น ม.1 ถึง ม.6 และเลขห้องจากน้อยไปมาก</CardDescription>
            </CardHeader>
            <CardContent className="pt-5 sm:pt-6">
              <ExecutiveRoomChart data={roomChart} />
              <RoomChartTextSummary data={roomChart} />
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="border-b bg-indigo-50/70">
              <CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5" aria-hidden="true" />แนวโน้ม 10 วันที่บันทึกล่าสุด</CardTitle>
            <CardDescription>จำนวนมาเรียน ขออนุญาตเข้าสาย สาย และขาดในเดือนนี้</CardDescription>
            </CardHeader>
            <CardContent className="pt-5 sm:pt-6">
              <ExecutiveTrendChart data={trendChart} />
              <TrendChartTextSummary data={trendChart} />
            </CardContent>
          </Card>
        </div>
      </section>
        </div>
      </details>
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-brand-foreground/65">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function ActionSignalLink({
  action,
  detail,
  href,
  icon: Icon,
  label,
  tone,
  unit,
  value,
}: {
  action: string;
  detail: string;
  href: string;
  icon: LucideIcon;
  label: string;
  tone: "danger" | "good" | "warning";
  unit: string;
  value: number;
}) {
  const toneClass = {
    danger: "bg-rose-100 text-rose-800",
    good: "bg-emerald-100 text-emerald-800",
    warning: "bg-amber-100 text-amber-800",
  }[tone];

  return (
    <Link className="interactive-lift group flex min-h-36 flex-col justify-between bg-card p-4 hover:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:p-5" href={href}>
      <div className="flex items-start justify-between gap-3">
        <div className={`flex h-10 w-10 items-center justify-center rounded-md ${toneClass}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <span className="flex items-center gap-1 text-sm font-medium text-brand">
          {action}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-4">
        <p className="font-medium">{label}</p>
        <p className="mt-1 text-3xl font-semibold tabular-nums">{compactNumber(value)} <span className="text-sm font-normal text-muted-foreground">{unit}</span></p>
        <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
      </div>
    </Link>
  );
}

function RoomsPriorityList({
  rooms,
  today,
}: {
  rooms: ClassroomOverview[];
  today: string;
}) {
  if (!rooms.length) {
    return (
      <div className="rounded-xl border bg-emerald-50 px-5 py-8 text-center text-emerald-900">
        <CheckCircle2 className="mx-auto h-7 w-7" aria-hidden="true" />
        <p className="mt-3 font-medium">ทุกห้องเรียบร้อย</p>
        <p className="mt-1 text-sm opacity-75">ทุกห้องเช็กชื่อแล้วและไม่พบรายการสายหรือขาด</p>
      </div>
    );
  }

  return (
    <div className="panel-surface divide-y overflow-hidden rounded-xl">
      {rooms.map((room, index) => (
        <Link
          className="group grid min-h-20 gap-3 px-4 py-4 transition-colors hover:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:items-center"
          href={`/reports/attendance?view=daily&date=${today}&classroomId=${room.id}#room-detail`}
          key={room.id}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-muted text-sm font-semibold tabular-nums text-muted-foreground" aria-label={`ลำดับ ${index + 1}`}>
            {index + 1}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">ห้อง {room.name}</h3>
              <span className={room.session_id ? "rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-800" : "rounded-full bg-muted px-2 py-1 text-xs font-medium text-foreground"}>
                {room.session_id ? "เช็กแล้ว" : "ยังไม่เช็ก"}
              </span>
            </div>
            <RoomIssueTags room={room} />
          </div>
          <div className="flex items-center justify-between gap-3 pl-12 text-sm font-medium text-brand sm:pl-0">
            ดู {Number(room.student_count)} คน
            <ChevronRight className="h-5 w-5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </div>
        </Link>
      ))}
    </div>
  );
}

function RoomIssueTags({ room }: { room: ClassroomOverview }) {
  const unrecorded = roomUnrecordedCount(room);

  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {!room.session_id ? <span className="text-muted-foreground">ยังไม่มีรอบเช็กชื่อ</span> : null}
      {Number(room.absent_count) > 0 ? <span className="font-medium text-rose-800">ขาด {Number(room.absent_count)}</span> : null}
      {Number(room.late_count) > 0 ? <span className="font-medium text-amber-800">สาย {Number(room.late_count)}</span> : null}
      {unrecorded > 0 ? <span className="text-muted-foreground">ผลยังไม่ครบ {unrecorded}</span> : null}
    </div>
  );
}

function StaffFollowUp({ people, today }: { people: StaffPerson[]; today: string }) {
  return (
    <section className="panel-surface overflow-hidden rounded-xl" aria-labelledby="staff-follow-up-title">
      <header className="flex items-start justify-between gap-3 border-b p-4">
        <div>
          <h2 className="font-semibold" id="staff-follow-up-title">บุคลากรที่ควรติดตาม</h2>
          <p className="mt-1 text-sm text-muted-foreground">ยังไม่ลงเวลา สาย หรือขาด</p>
        </div>
        <Link className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-brand hover:underline" href={`/reports/staff?view=daily&date=${today}`}>ดูทั้งหมด</Link>
      </header>
      {people.length ? (
        <div className="divide-y px-4">
          {people.map((person) => (
            <Link
              className="flex min-h-16 items-center justify-between gap-3 py-3 transition-colors hover:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              href={`/reports/staff/people/${person.user_id}`}
              key={person.user_id}
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{person.fullname}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{person.employee_code} · เข้า {person.time_in ?? "-"}</p>
              </div>
              <StatusBadge className="shrink-0" status={person.status} />
            </Link>
          ))}
        </div>
      ) : (
        <div className="px-5 py-8 text-center text-emerald-900">
          <CheckCircle2 className="mx-auto h-6 w-6" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium">ไม่พบบุคลากรที่ต้องติดตาม</p>
        </div>
      )}
    </section>
  );
}

function TodayEvents({ events }: { events: CalendarEvent[] }) {
  return (
    <section className="panel-surface overflow-hidden rounded-xl" aria-labelledby="executive-events-title">
      <header className="flex items-start justify-between gap-3 border-b p-4">
        <div>
          <h2 className="font-semibold" id="executive-events-title">บริบทจากปฏิทิน</h2>
          <p className="mt-1 text-sm text-muted-foreground">กิจกรรมอาจอธิบายตัวเลขที่ต่างจากปกติ</p>
        </div>
        <Button asChild size="sm" variant="ghost">
          <Link href="/calendar">เปิดปฏิทิน</Link>
        </Button>
      </header>
      {events.length ? (
        <div className="divide-y px-4">
          {events.map((event) => (
            <div className="flex items-start justify-between gap-3 py-3" key={event.id}>
              <div className="min-w-0">
                <p className="font-medium">{event.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{event.location ?? "ไม่ระบุสถานที่"}</p>
              </div>
              <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground">{event.event_type}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="px-5 py-7 text-center text-sm text-muted-foreground">วันนี้ยังไม่มีกิจกรรมในปฏิทิน</div>
      )}
    </section>
  );
}

function RoomChartTextSummary({ data }: { data: ExecutiveRoomChartItem[] }) {
  return (
    <details className="mt-4 border-t pt-3 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium text-brand">ดูตัวเลขประกอบกราฟรายห้อง</summary>
      <ul className="space-y-2 pb-2 pt-2 text-muted-foreground">
        {data.map((room) => (
          <li className="flex flex-wrap justify-between gap-2" key={room.name}>
            <span>ห้อง {room.name}</span>
            <span className="tabular-nums">ขอเข้าสาย {room.authorizedLate} · ยังไม่ครบ {room.unrecorded} · ขาด {room.absent} · สาย {room.late}</span>
          </li>
        ))}
        {!data.length ? <li>ยังไม่มีข้อมูลห้องเรียน</li> : null}
      </ul>
    </details>
  );
}

function TrendChartTextSummary({ data }: { data: ExecutiveTrendChartItem[] }) {
  return (
    <details className="mt-4 border-t pt-3 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium text-brand">ดูตัวเลขประกอบกราฟแนวโน้ม</summary>
      <ul className="space-y-2 pb-2 pt-2 text-muted-foreground">
        {data.map((day) => (
          <li className="flex flex-wrap justify-between gap-2" key={day.date}>
            <span>วันที่ {day.date}</span>
            <span className="tabular-nums">มา {day.present} · ขอเข้าสาย {day.authorizedLate} · สาย {day.late} · ขาด {day.absent}</span>
          </li>
        ))}
        {!data.length ? <li>ยังไม่มีข้อมูลแนวโน้มในเดือนนี้</li> : null}
      </ul>
    </details>
  );
}
