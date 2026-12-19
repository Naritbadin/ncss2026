import type { RowDataPacket } from "mysql2";
import { AlertCircle, CalendarDays, CheckCircle2, ClipboardCheck, Search, ShieldCheck, Upload, UserRoundCheck } from "lucide-react";
import Link from "next/link";

import { verifyTeacherAttendanceFromForm } from "@/actions/attendance";
import { DailyOperationsOverview, type DashboardStaffSignal } from "@/components/daily-operations-overview";
import { WorkHomePanel } from "@/components/work-home-panel";
import { InlineActionForm } from "@/components/inline-action-form";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import type { AttendanceRoomSignal } from "@/lib/attendance-dashboard";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate } from "@/lib/school-time";
import { activeStaffOnDateSql } from "@/lib/staff-roster";
import { getWorkItems } from "@/lib/work-management-data";

export const dynamic = "force-dynamic";

type TeacherAttendanceRow = RowDataPacket & {
  attendance_id: number | null;
  employee_code: string;
  firstname: string;
  fullname: string;
  is_verified: number | null;
  lastname: string;
  prefix: string | null;
  status: string | null;
  time_in: string | null;
  time_out: string | null;
  user_id: number;
  username: string;
};

type RoomTask = RowDataPacket & AttendanceRoomSignal & {
  classroom_id: number;
};

type CalendarTask = RowDataPacket & {
  title: string;
  start_time: string | null;
  event_type: string;
};

async function getAdminDashboard() {
  const today = bangkokNow().date;
  const [[roomStats], [staffStats], [rooms], [teachers], [events], [dataHealthRows]] = await Promise.all([
    db.execute<RowDataPacket[]>(
      `SELECT
         COUNT(DISTINCT c.id) total_rooms,
         COUNT(DISTINCT sas.id) submitted_rooms,
         COUNT(DISTINCT c.id) - COUNT(DISTINCT sas.id) missing_rooms
       FROM classrooms c
       INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
       LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=c.id AND sas.attendance_date=:today`,
      { today },
    ),
    db.execute<RowDataPacket[]>(
      `SELECT
         COUNT(DISTINCT u.id) active_staff,
         COUNT(DISTINCT ta.id) checked_in,
         COUNT(DISTINCT CASE WHEN ta.id IS NULL THEN u.id END) missing_checkin,
         COUNT(DISTINCT CASE WHEN ta.id IS NOT NULL AND COALESCE(ta.is_verified,FALSE)=FALSE THEN ta.id END) unverified,
         COUNT(DISTINCT CASE WHEN ta.status='สาย' THEN ta.id END) late_staff
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id AND ta.attendance_date=:today
         WHERE u.deleted_at IS NULL
         AND u.role IN ('admin','teacher','trainee')
         AND ${activeStaffOnDateSql("today")}`,
      { today },
    ),
    db.execute<RoomTask[]>(
      `SELECT c.id,c.id classroom_id,c.name,c.class_level,c.room,COUNT(DISTINCT se.student_id) student_count,
              sas.id session_id,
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
       GROUP BY c.id,c.name,c.class_level,c.room,sas.id
       ORDER BY c.class_level,c.room`,
      { today },
    ),
    db.execute<TeacherAttendanceRow[]>(
      `SELECT
        u.id AS user_id,
        u.username,
        COALESCE(t.employee_code,u.username) employee_code,
        CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) fullname,
        ta.id AS attendance_id,
        u.prefix,
        u.firstname,
        u.lastname,
        ta.time_in,
        ta.time_out,
        COALESCE(ta.status, 'ยังไม่ลงเวลา') AS status,
        COALESCE(ta.is_verified, FALSE) AS is_verified
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       LEFT JOIN teacher_attendance ta ON ta.teacher_id = u.id AND ta.attendance_date = :today
       WHERE u.deleted_at IS NULL
         AND u.role IN ('teacher', 'admin', 'trainee')
         AND ${activeStaffOnDateSql("today")}
       ORDER BY
         ta.time_in IS NULL,
         ta.time_in,
         ta.id IS NULL,
         u.firstname,u.lastname`,
      { today },
    ),
    db.execute<CalendarTask[]>(
      `SELECT title,start_time,event_type
       FROM school_calendar_events
       WHERE event_date<=:today AND COALESCE(end_date,event_date)>=:today
       ORDER BY start_time,title
       LIMIT 6`,
      { today },
    ),
    db.execute<RowDataPacket[]>(
      `SELECT
         (SELECT COUNT(*) FROM students s
          WHERE s.deleted_at IS NULL
            AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
            AND (s.birth_date IS NULL OR s.citizen_id IS NULL OR s.citizen_id='')) warning_count,
         (SELECT COUNT(*) FROM classrooms c
          INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
          LEFT JOIN classroom_advisors ca ON ca.classroom_id=c.id
          WHERE ca.id IS NULL)
         + IF((SELECT COUNT(*) FROM academic_years WHERE is_active=TRUE)=0,1,0)
         + IF((SELECT COUNT(*) FROM terms WHERE is_active=TRUE)=0,1,0) blocking_count`,
    ),
  ]);

  return {
    events,
    dataHealth: dataHealthRows[0] ?? {},
    roomStats: roomStats[0] ?? {},
    rooms,
    staffStats: staffStats[0] ?? {},
    teachers,
    today,
  };
}

function TodayAction({
  description,
  done,
  href,
  label,
  title,
}: {
  description: string;
  done: boolean;
  href: string;
  label: string;
  title: string;
}) {
  return (
    <div className="flex flex-col gap-3 border-b py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${done ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
          {done ? <CheckCircle2 className="h-5 w-5" /> : <AlertCircle className="h-5 w-5" />}
        </span>
        <div>
          <p className="font-semibold">{title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      <Button asChild className="w-full sm:w-auto" variant={done ? "outline" : "default"}>
        <Link href={href}>{label}</Link>
      </Button>
    </div>
  );
}

function StaffVerificationMobileList({ teachers }: { teachers: TeacherAttendanceRow[] }) {
  if (!teachers.length) {
    return (
      <div className="rounded-md border bg-muted px-4 py-8 text-center text-sm text-muted-foreground lg:hidden">
        ไม่มีรายการลงเวลาที่ต้องตรวจเพิ่มเติม
      </div>
    );
  }

  return (
    <div className="grid gap-3 lg:hidden">
      {teachers.map((teacher) => (
        <article className="space-y-3 rounded-md border bg-white p-4" key={teacher.user_id}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-semibold">
                {teacher.prefix}{teacher.firstname} {teacher.lastname}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{teacher.username}</p>
            </div>
            <StatusBadge status={teacher.status} />
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-md bg-muted/60 px-3 py-2">
              <p className="text-xs text-muted-foreground">เวลาเข้า</p>
              <p className="mt-1 font-medium">{teacher.time_in ?? "-"}</p>
            </div>
            <div className="rounded-md bg-muted/60 px-3 py-2">
              <p className="text-xs text-muted-foreground">เวลาออก</p>
              <p className="mt-1 font-medium">{teacher.time_out ?? "-"}</p>
            </div>
          </div>
          {teacher.is_verified ? (
            <div className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              ตรวจสอบแล้ว
            </div>
          ) : teacher.attendance_id ? (
            <InlineActionForm action={verifyTeacherAttendanceFromForm} successMessage="">
              <input name="attendanceId" type="hidden" value={teacher.attendance_id} />
              <SubmitButton className="w-full" pendingText="กำลังตรวจสอบ" size="sm">
                ตรวจสอบแล้ว
              </SubmitButton>
            </InlineActionForm>
          ) : (
            <StatusBadge status="ยังไม่ลงเวลา" />
          )}
        </article>
      ))}
    </div>
  );
}

export default async function AdminPage() {
  const user = await requireRole(["admin"]);
  const [{ dataHealth, events, roomStats, rooms, staffStats, teachers, today }, schoolWork] = await Promise.all([
    getAdminDashboard(),
    getWorkItems({ actorId: user.id, filters: { assigneeId: null, endDate: null, groupId: null, q: "", startDate: null, status: "all", year: null }, role: user.role }),
  ]);
  const missingRooms = Number(roomStats.missing_rooms ?? 0);
  const missingCheckin = Number(staffStats.missing_checkin ?? 0);
  const unverified = Number(staffStats.unverified ?? 0);
  const pendingWork = missingRooms + missingCheckin + unverified;
  const warningCount = Number(dataHealth.warning_count ?? 0);
  const blockingCount = Number(dataHealth.blocking_count ?? 0);
  const missingRoomRows = rooms.filter((room) => !room.session_id).slice(0, 8);
  const verificationRows = teachers.filter((teacher) => !teacher.attendance_id || !teacher.is_verified).slice(0, 8);
  const staffOverview: DashboardStaffSignal[] = teachers.map((teacher) => ({
    attendance_id: teacher.attendance_id,
    employee_code: teacher.employee_code,
    fullname: teacher.fullname,
    is_verified: Number(teacher.is_verified ?? 0),
    status: teacher.status ?? "ยังไม่ลงเวลา",
    time_in: teacher.time_in,
    time_out: teacher.time_out,
    user_id: teacher.user_id,
  }));
  const priorityAction = missingRooms
    ? "ติดตามห้องที่ยังไม่เช็คชื่อ"
    : missingCheckin
      ? "ตรวจบุคลากรที่ยังไม่ลงเวลา"
      : unverified
        ? "ยืนยันรายการลงเวลาที่รอตรวจสอบ"
        : "งานตรวจวันนี้เรียบร้อย";

  return (
    <div className="campus-home">
      <PageHeader
        actions={
          <>
            <Button asChild><Link href="#staff-verification">ตรวจรายการลงเวลา</Link></Button>
          </>
        }
        description={<span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4" aria-hidden="true" />{formatThaiDate(today)} · งานต่อไปที่ควรทำ: {priorityAction}</span>}
        title="ตรวจงานวันนี้"
      />

      <dl className="campus-summary" aria-label="ความคืบหน้าวันนี้">
        <div><dt>ห้องเช็กชื่อแล้ว</dt><dd>{Number(roomStats.submitted_rooms ?? 0)} <span className="text-sm font-normal text-muted-foreground">/ {Number(roomStats.total_rooms ?? 0)} ห้อง</span></dd></div>
        <div><dt>บุคลากรลงข้อมูลแล้ว</dt><dd>{Number(staffStats.checked_in ?? 0)} <span className="text-sm font-normal text-muted-foreground">/ {Number(staffStats.active_staff ?? 0)} คน</span></dd></div>
        <div><dt>ยังไม่ลงเวลา</dt><dd>{missingCheckin} <span className="text-sm font-normal text-muted-foreground">คน</span></dd></div>
        <div><dt><a className="inline-flex min-h-11 items-center text-brand underline underline-offset-4" href="#staff-verification">รายการรอตรวจสอบ</a></dt><dd>{unverified} <span className="text-sm font-normal text-muted-foreground">รายการ</span></dd></div>
      </dl>

      <DailyOperationsOverview date={today} rooms={rooms} staff={staffOverview} />

      <Card className="overflow-hidden" id="staff-verification">
        <CardHeader className="border-b bg-surface-strong">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <CardTitle className="flex items-center gap-2 text-lg">
              <UserRoundCheck className="h-5 w-5" aria-hidden="true" />
              ข้อยกเว้นการลงเวลาที่ต้องตรวจ
            </CardTitle>
            <Button asChild size="sm" variant="outline">
              <Link href={`/reports/staff?view=daily&date=${today}&filter=unverified#staff-list`}>ดูรายการรอตรวจทั้งหมด</Link>
            </Button>
          </div>
          <CardDescription>
            แสดงสูงสุด 8 คนที่ยังไม่ลงเวลาหรือยังไม่ผ่านการยืนยัน
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5 sm:pt-6">
          <StaffVerificationMobileList teachers={verificationRows} />
          <div className="hidden overflow-hidden rounded-md border lg:block">
            <Table className="min-w-[760px]" scrollLabel="ข้อยกเว้นการลงเวลาบุคลากร">
              <TableHeader>
                <TableRow>
                  <TableHead>ครู/บุคลากร</TableHead>
                  <TableHead>เวลาเข้า</TableHead>
                  <TableHead>เวลาออก</TableHead>
                  <TableHead>สถานะ</TableHead>
                  <TableHead className="text-right">การตรวจสอบ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {verificationRows.length === 0 ? (
                  <TableRow>
                    <TableCell className="text-muted-foreground" colSpan={5}>
                      ไม่มีรายการลงเวลาที่ต้องตรวจเพิ่มเติม
                    </TableCell>
                  </TableRow>
                ) : (
                  verificationRows.map((teacher) => (
                    <TableRow key={teacher.user_id}>
                      <TableCell>
                        <p className="font-medium">
                          {teacher.prefix}{teacher.firstname} {teacher.lastname}
                        </p>
                        <p className="text-xs text-muted-foreground">{teacher.username}</p>
                      </TableCell>
                      <TableCell>{teacher.time_in ?? "-"}</TableCell>
                      <TableCell>{teacher.time_out ?? "-"}</TableCell>
                      <TableCell><StatusBadge status={teacher.status} /></TableCell>
                      <TableCell className="text-right">
                        {teacher.is_verified ? (
                          <span className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            ตรวจสอบแล้ว
                          </span>
                        ) : teacher.attendance_id ? (
                          <InlineActionForm action={verifyTeacherAttendanceFromForm} successMessage="">
                            <input name="attendanceId" type="hidden" value={teacher.attendance_id} />
                            <SubmitButton pendingText="กำลังตรวจสอบ" size="sm">
                              ตรวจสอบแล้ว
                            </SubmitButton>
                          </InlineActionForm>
                        ) : (
                          <StatusBadge status="ยังไม่ลงเวลา" />
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <WorkHomePanel items={schoolWork} />
      <details className="campus-disclosure">
        <summary>ห้องที่ยังไม่เช็กชื่อและกิจกรรมวันนี้</summary>
        <div className="campus-disclosure-body"><div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <section className="scroll-mt-24 space-y-4" aria-labelledby="missing-rooms-title">
          <header>
            <h2 className="flex items-center gap-2 text-lg font-semibold" id="missing-rooms-title">
              <ClipboardCheck className="h-5 w-5" />
              ห้องที่ยังไม่เช็คชื่อ
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">แสดงสูงสุด 8 ห้องแรกที่ยังไม่ส่งข้อมูลวันนี้</p>
          </header>
            {missingRoomRows.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {missingRoomRows.map((room) => (
                  <Link
                    className="panel-surface interactive-lift rounded-md p-4 hover:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    href={`/homeroom?classroomId=${room.classroom_id}&date=${today}`}
                    key={room.classroom_id}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold">{room.name}</p>
                      <StatusBadge status="ยังไม่ยืนยัน" />
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">นักเรียน {Number(room.student_count)} คน</p>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CheckCircle2}
                title="ทุกห้องส่งข้อมูลแล้ว"
                description="วันนี้ไม่มีห้องที่ค้างการเช็คชื่อ"
              />
            )}
        </section>

        <section className="space-y-4" aria-labelledby="today-events-title">
          <header>
            <h2 className="flex items-center gap-2 text-lg font-semibold" id="today-events-title">
              <CalendarDays className="h-5 w-5" />
              กิจกรรมวันนี้
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">ข้อมูลจากปฏิทินโรงเรียน</p>
          </header>
            {events.length ? (
              <div className="panel-surface divide-y rounded-lg px-4">
                {events.map((event, index) => (
                  <div className="py-3" key={`${event.title}-${index}`}>
                    <p className="font-medium">{event.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {event.start_time ?? "ทั้งวัน"} · {event.event_type}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CalendarDays}
                title="ยังไม่มีกิจกรรมวันนี้"
                description="เพิ่มกิจกรรมได้จากเมนูปฏิทินโรงเรียน"
                action={<Button asChild variant="outline"><Link href="/calendar">เปิดปฏิทิน</Link></Button>}
              />
            )}
        </section>
      </div></div>
      </details>
      <details className="campus-disclosure">
        <summary>เครื่องมือธุรการและลำดับงาน</summary>
        <div className="campus-disclosure-body space-y-6"><section aria-labelledby="admin-inbox-title" className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold" id="admin-inbox-title">กล่องงานธุรการ</h2>
          <p className="mt-1 text-sm text-muted-foreground">เริ่มจากงานค้าง ค้นหาคนที่ต้องแก้ แล้วจึงตรวจหรือนำเข้าข้อมูล</p>
        </div>
        <div className="grid gap-4 xl:grid-cols-[0.85fr_1.5fr_0.95fr]">
          <article className="rounded-xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <h3 className="font-semibold text-brand-foreground">งานต้องทำวันนี้</h3>
                <p className="mt-1 text-sm text-brand-foreground">มี {pendingWork.toLocaleString("th-TH")} รายการจากการเช็คชื่อและลงเวลา</p>
              </div>
            </div>
            <Button asChild className="mt-4 w-full" variant="outline"><Link href="#today-work-title">เปิดลำดับงานวันนี้</Link></Button>
          </article>

          <article className="rounded-xl border border-brand-border bg-brand-soft/60 p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <Search aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
              <div>
                <h3 className="font-semibold">ค้นหาแล้วเปิดงานแก้ไข</h3>
                <p className="mt-1 text-sm text-muted-foreground">ค้นหานักเรียนหรือบุคลากรจากชื่อ รหัส เลขบัตร หรือ username</p>
              </div>
            </div>
            <form action="/admin/people" className="mt-4 grid gap-2 sm:grid-cols-[140px_1fr_auto]">
              <Select aria-label="ประเภทบุคคลที่ต้องการค้นหา" name="type" defaultValue="students">
                <option value="students">นักเรียน</option>
                <option value="staff">บุคลากร</option>
              </Select>
              <Input aria-label="คำค้นหาบุคคล" name="q" placeholder="ชื่อ รหัส เลขบัตร หรือ username" required />
              <Button type="submit"><Search aria-hidden="true" className="h-4 w-4" />ค้นหา</Button>
            </form>
          </article>

          <article className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div>
                <h3 className="font-semibold">สุขภาพข้อมูล</h3>
                <p className="mt-1 text-sm text-muted-foreground">ข้อมูลสำคัญยังไม่ครบ {warningCount.toLocaleString("th-TH")} รายการ</p>
                <p className="mt-1 text-sm text-muted-foreground">{blockingCount ? `มี ${blockingCount.toLocaleString("th-TH")} เรื่องที่ต้องแก้ก่อนใช้งาน` : "ไม่พบเรื่องที่กีดขวางงานประจำวัน"}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
              <Button asChild variant="outline"><Link href="/admin/data-health"><ShieldCheck aria-hidden="true" className="h-4 w-4" />ตรวจสุขภาพข้อมูล</Link></Button>
              <Button asChild variant="outline"><Link href="/admin/import-export"><Upload aria-hidden="true" className="h-4 w-4" />นำเข้า / ส่งออก</Link></Button>
            </div>
          </article>
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="today-work-title">
        <header>
          <h2 className="text-lg font-semibold" id="today-work-title">เริ่มใช้งานวันนี้</h2>
          <p className="mt-1 text-sm text-muted-foreground">ตรวจห้องที่ยังไม่เช็คชื่อ ตรวจเวลาบุคลากร แล้วค่อยเปิดรายงานสรุปส่งผู้บริหาร</p>
        </header>
        <nav aria-label="ข้ามไปส่วนสำคัญ" className="flex gap-2 overflow-x-auto pb-1">
          <a className="min-h-11 shrink-0 rounded-full border bg-card px-4 py-2 text-sm font-medium hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href="#daily-operations-overview">ภาพรวมทั้งหมด</a>
          <a className="min-h-11 shrink-0 rounded-full border bg-card px-4 py-2 text-sm font-medium hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href="#missing-rooms-title">ห้องที่ยังไม่เช็ค</a>
          <a className="min-h-11 shrink-0 rounded-full border bg-card px-4 py-2 text-sm font-medium hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href="#staff-verification">รายการรอตรวจ</a>
        </nav>
        <div className="panel-surface rounded-xl px-4 sm:px-5">
          <TodayAction
            done={missingRooms === 0}
            href="/reports/attendance"
            label={missingRooms ? "ดูห้องที่ยังไม่เช็ค" : "เปิดรายงานการมาเรียน"}
            title="1. ตรวจการเช็คชื่อนักเรียน"
            description={missingRooms ? `ยังมี ${missingRooms} ห้องที่ยังไม่ส่งข้อมูลวันนี้` : "ทุกห้องส่งข้อมูลการมาเรียนวันนี้แล้ว"}
          />
          <TodayAction
            done={missingCheckin === 0}
            href="/reports/staff"
            label={missingCheckin ? "ดูบุคลากรที่ยังไม่ลงเวลา" : "เปิดรายงานบุคลากร"}
            title="2. ตรวจการลงเวลาบุคลากร"
            description={missingCheckin ? `ยังมี ${missingCheckin} คนที่ยังไม่ลงเวลาวันนี้` : "บุคลากรที่ปฏิบัติงานลงเวลาครบแล้ว"}
          />
          <TodayAction
            done={unverified === 0}
            href="#staff-verification"
            label={unverified ? "ไปยืนยันรายการ" : "ดูรายการตรวจสอบ"}
            title="3. ยืนยันรายการลงเวลาที่รอตรวจ"
            description={unverified ? `มี ${unverified} รายการที่รอธุรการตรวจสอบ` : "ไม่มีรายการลงเวลาที่รอการตรวจสอบ"}
          />
        </div>
      </section></div>
      </details>
    </div>
  );
}
