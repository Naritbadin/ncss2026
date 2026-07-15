import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { BarChart3, CalendarRange, CalendarDays, Settings2, Users } from "lucide-react";

import { ClassAttendanceResetActionForm } from "@/components/admin-attendance-forms";
import { AttendanceOverviewChartLoader } from "@/components/attendance-overview-chart-loader";
import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { PdfExportButton } from "@/components/pdf-export-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { bangkokNow, formatThaiDate, monthRange, normalizeDateInput, normalizeMonthInput } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type ClassroomRow = RowDataPacket & { id: number; name: string };
type OverviewRow = RowDataPacket & { id:number;name:string;student_count:number;session_id:number|null;present_count:number;late_count:number;leave_count:number;absent_count:number };
type SummaryRow = RowDataPacket & { status: string; count: number };
type PersonRow = RowDataPacket & {
  id: number; student_number: number | null; student_code: string; fullname: string;
  status: string | null; note: string | null; present_count: number; late_count: number; leave_count: number; absent_count: number; total_count: number;
};
type Props = { searchParams?: Promise<{ classroomId?: string; date?: string; mode?: string; month?: string; page?: string; view?: string }> };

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
    <div className="grid gap-3 md:hidden">
      {people.map((person) => {
        const attended = Number(person.present_count) + Number(person.late_count);
        const total = Number(person.total_count);
        const attendanceRate = total ? `${Math.round((attended / total) * 100)}%` : "-";

        return (
          <div className="rounded-md border bg-white p-4" key={person.id}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link className="inline-flex min-h-11 items-center font-semibold hover:underline" href={`/reports/attendance/students/${person.id}?classroomId=${classroomId}&month=${month}`}>
                  {person.fullname}
                </Link>
                <p className="mt-1 text-xs text-muted-foreground">
                  เลขที่ {person.student_number ?? "-"} · {person.student_code}
                </p>
              </div>
              {view === "daily" ? <StatusBadge status={person.status ?? "ยังไม่ยืนยัน"} /> : <span className="rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">{attendanceRate}</span>}
            </div>

            {view === "monthly" ? (
              <div className="mt-3 grid grid-cols-4 gap-2 text-center text-sm">
                <div className="rounded-md bg-muted px-2 py-2"><p className="text-xs text-muted-foreground">มา</p><p className="font-semibold tabular-nums">{person.present_count}</p></div>
                <div className="rounded-md bg-muted px-2 py-2"><p className="text-xs text-muted-foreground">สาย</p><p className="font-semibold tabular-nums">{person.late_count}</p></div>
                <div className="rounded-md bg-muted px-2 py-2"><p className="text-xs text-muted-foreground">ลา</p><p className="font-semibold tabular-nums">{person.leave_count}</p></div>
                <div className="rounded-md bg-muted px-2 py-2"><p className="text-xs text-muted-foreground">ขาด</p><p className="font-semibold tabular-nums">{person.absent_count}</p></div>
              </div>
            ) : null}
            {view === "daily" && person.note ? <p className="mt-3 text-sm text-muted-foreground">หมายเหตุ: {person.note}</p> : null}

            <Button asChild className="mt-3 w-full" size="sm" variant="outline">
              <Link href={`/reports/attendance/students/${person.id}?classroomId=${classroomId}&month=${month}`}>
                เปิดประวัติรายบุคคล
              </Link>
            </Button>
          </div>
        );
      })}
    </div>
  );
}

export default async function AttendanceReportPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const params = await searchParams;
  const requestedPage = pageParam(params?.page);
  const today = bangkokNow().date;
  const view = params?.view === "monthly" ? "monthly" : "daily";
  const manageMode = user.role === "admin" && params?.mode === "manage";
  const date = normalizeDateInput(params?.date) ?? today;
  const month = normalizeMonthInput(params?.month) ?? today.slice(0, 7);
  const selectedMonthRange = monthRange(month)!;
  const [classrooms] = await db.execute<ClassroomRow[]>(
    user.role === "teacher"
      ? `SELECT c.id,c.name FROM classrooms c INNER JOIN classroom_advisors ca ON ca.classroom_id=c.id
         INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
         WHERE ca.teacher_user_id=:userId ORDER BY c.class_level,c.room`
      : `SELECT c.id,c.name FROM classrooms c INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
         ORDER BY c.class_level,c.room`,
    user.role === "teacher" ? { userId: user.id } : {},
  );
  const requestedId = Number(params?.classroomId);
  const classroom = classrooms.find((item) => item.id === requestedId) ?? classrooms[0];
  const classroomId = classroom?.id ?? 0;
  const [overview] = user.role !== "teacher" && view === "daily"
    ? await db.execute<OverviewRow[]>(`SELECT c.id,c.name,COUNT(DISTINCT se.student_id) student_count,sas.id session_id,
       COUNT(DISTINCT CASE WHEN sar.status='มาเรียน' THEN sar.id END) present_count,
       COUNT(DISTINCT CASE WHEN sar.status='สาย' THEN sar.id END) late_count,
       COUNT(DISTINCT CASE WHEN sar.status IN ('ลาป่วย','ลากิจ') THEN sar.id END) leave_count,
       COUNT(DISTINCT CASE WHEN sar.status='ขาด' THEN sar.id END) absent_count
       FROM classrooms c INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
       LEFT JOIN student_enrollments se ON se.classroom_id=c.id AND se.status='กำลังศึกษา'
       LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=c.id AND sas.attendance_date=:date
       LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id
       GROUP BY c.id,c.name,sas.id ORDER BY c.class_level,c.room`,{date})
    : [[] as OverviewRow[],[]];

  const [summary] = classroomId
    ? await db.execute<SummaryRow[]>(
        view === "daily"
          ? `SELECT sar.status,COUNT(*) count FROM student_attendance_sessions sas
             INNER JOIN student_attendance_records sar ON sar.session_id=sas.id
             WHERE sas.classroom_id=:classroomId AND sas.attendance_date=:date GROUP BY sar.status`
          : `SELECT sar.status,COUNT(*) count FROM student_attendance_sessions sas
             INNER JOIN student_attendance_records sar ON sar.session_id=sas.id
             WHERE sas.classroom_id=:classroomId
               AND sas.attendance_date >= :monthStart
               AND sas.attendance_date < :monthEnd
             GROUP BY sar.status`,
        view === "daily"
          ? { classroomId, date }
          : { classroomId, monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
      )
    : [[] as SummaryRow[], []];
  const counts = Object.fromEntries(summary.map((item) => [item.status, Number(item.count)]));
  const [people] = classroomId
    ? await db.execute<PersonRow[]>(
        view === "daily"
          ? `SELECT s.id,se.student_number,s.student_code,CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,sar.status,sar.note,
             0 present_count,0 late_count,0 leave_count,0 absent_count,0 total_count
             FROM student_enrollments se INNER JOIN students s ON s.id=se.student_id
             INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
             LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=se.classroom_id AND sas.attendance_date=:date
             LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id AND sar.student_id=s.id
             WHERE se.classroom_id=:classroomId AND se.status='กำลังศึกษา' ORDER BY se.student_number`
          : `SELECT s.id,se.student_number,s.student_code,CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,NULL status,NULL note,
             SUM(sar.status='มาเรียน') present_count,SUM(sar.status='สาย') late_count,
             SUM(sar.status IN ('ลาป่วย','ลากิจ')) leave_count,SUM(sar.status='ขาด') absent_count,
             COUNT(sar.id) total_count
             FROM student_enrollments se INNER JOIN students s ON s.id=se.student_id
             INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
             LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=se.classroom_id
               AND sas.attendance_date >= :monthStart
               AND sas.attendance_date < :monthEnd
             LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id AND sar.student_id=s.id
             WHERE se.classroom_id=:classroomId AND se.status='กำลังศึกษา'
             GROUP BY s.id,se.student_number,s.student_code,s.prefix,s.firstname,s.lastname ORDER BY se.student_number`,
        view === "daily"
          ? { classroomId, date }
          : { classroomId, monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
      )
    : [[] as PersonRow[], []];
  const peopleTotal = people.length;
  const page = clampPage(requestedPage, peopleTotal, PAGE_SIZE);
  const peopleOffset = pageOffset(page, PAGE_SIZE);
  const pagedPeople = people.slice(peopleOffset, peopleOffset + PAGE_SIZE);
  const total = Object.values(counts).reduce((sum, value) => sum + Number(value), 0);
  const presentCount = Number(counts["มาเรียน"] ?? 0);
  const lateCount = Number(counts["สาย"] ?? 0);
  const leaveCount = Number(counts["ลาป่วย"] ?? 0) + Number(counts["ลากิจ"] ?? 0);
  const absentCount = Number(counts["ขาด"] ?? 0);
  const attendedCount = presentCount + lateCount;
  const attendanceRate = total ? Math.round((attendedCount / total) * 100) : 0;
  const reportTitle = user.role === "teacher" ? "สรุปห้องที่ปรึกษา" : "รายงานการมาเรียน";
  const reportDescription = view === "daily"
    ? `${formatThaiDate(date)} · ห้อง ${classroom?.name ?? "-"}`
    : `เดือน ${month} · ห้อง ${classroom?.name ?? "-"}`;
  const overviewChart = overview.map((room) => {
    const present = Number(room.present_count);
    const late = Number(room.late_count);
    const leave = Number(room.leave_count);
    const absent = Number(room.absent_count);
    const studentCount = Number(room.student_count);
    return {
      id: Number(room.id),
      name: room.name,
      studentCount,
      present,
      late,
      leave,
      absent,
      unrecorded: Math.max(studentCount - present - late - leave - absent, 0),
      confirmed: Boolean(room.session_id),
    };
  });

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-brand">รายงาน</p>
          <h2 className="mt-1 text-2xl font-semibold">{reportTitle}</h2>
          <p className="mt-1 text-muted-foreground">{reportDescription}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 xl:flex">
          <Button asChild className="w-full xl:w-auto" variant={view === "daily" ? "default" : "outline"}>
            <Link href={`?view=daily&classroomId=${classroomId}&date=${date}${manageMode ? "&mode=manage" : ""}#school-overview`}>ภาพรวมรายวัน</Link>
          </Button>
          <Button asChild className="w-full xl:w-auto" variant="outline">
            <Link href={`/reports/attendance/absent?date=${date}`}>สาย / ลา / ขาด</Link>
          </Button>
          <Button asChild className="w-full xl:w-auto" variant={view === "daily" ? "default" : "outline"}>
            <Link href={`?view=daily&classroomId=${classroomId}&date=${date}${manageMode ? "&mode=manage" : ""}#room-detail`}>รายห้องรายวัน</Link>
          </Button>
          <Button asChild className="w-full xl:w-auto" variant={view === "monthly" ? "default" : "outline"}>
            <Link href={`?view=monthly&classroomId=${classroomId}&month=${month}${manageMode ? "&mode=manage" : ""}#room-detail`}>รายห้องรายเดือน</Link>
          </Button>
        </div>
      </section>

      <Card className="scroll-mt-24 border-brand-border bg-brand-soft" id="school-overview">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><BarChart3 className="h-5 w-5" />สรุปก่อนดูรายละเอียด</CardTitle>
          <p className="text-sm text-muted-foreground">
            {total ? `อัตรามาเรียนรวม ${attendanceRate}% จากข้อมูลที่บันทึกแล้ว ${total} รายการ` : "ยังไม่มีข้อมูลเช็คชื่อในเงื่อนไขนี้"}
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SummaryMetric label="ทั้งหมด" value={total} />
            <SummaryMetric label="มาเรียน" value={presentCount} />
            <SummaryMetric label="สาย" value={lateCount} />
            <SummaryMetric label="ลา" value={leaveCount} />
            <SummaryMetric label="ขาด" value={absentCount} />
          </div>
        </CardContent>
      </Card>

      {overviewChart.length ? <Card><CardHeader><CardTitle>ภาพรวมทุกห้อง</CardTitle><p className="text-sm text-muted-foreground">เลื่อนเมาส์เพื่อดูตัวเลข หรือคลิกแท่งกราฟเพื่อเปิดรายละเอียดรายห้อง</p></CardHeader><CardContent><AttendanceOverviewChartLoader data={overviewChart} date={date} /></CardContent></Card>:null}
      <section className="scroll-mt-24 space-y-4" id="room-detail">
      <div className="rounded-lg border bg-white px-4 py-3 ring-1 ring-inset ring-brand-soft-hover">
        <p className="text-sm text-muted-foreground">รายละเอียดห้องที่เลือก</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <p className="text-lg font-semibold">{classroom?.name ?? "-"}</p>
          <p className="text-sm text-muted-foreground">{view === "daily" ? formatThaiDate(date) : `เดือน ${month}`}</p>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5" />เลือกช่วงรายงาน</CardTitle>
          <p className="text-sm text-muted-foreground">ค่าเริ่มต้นคือวันนี้และห้องที่เกี่ยวข้อง ผู้ใช้ทั่วไปดูข้อมูล ส่วน admin เปิดโหมดจัดการเมื่อต้องแก้หรือล้างข้อมูล</p>
        </CardHeader>
        <CardContent className="space-y-3">
      <form className="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
        <input type="hidden" name="view" value={view} />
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
            <Link href={`?view=daily&classroomId=${classroomId}&date=${bangkokNow().date}${manageMode ? "&mode=manage" : ""}#room-detail`}>วันนี้</Link>
          </Button>
        ) : (
          <Button asChild className="w-full sm:w-auto" variant="ghost">
            <Link href={`?view=monthly&classroomId=${classroomId}&month=${bangkokNow().date.slice(0, 7)}${manageMode ? "&mode=manage" : ""}#room-detail`}>เดือนนี้</Link>
          </Button>
        )}
        {user.role === "admin" ? (
          <Button asChild className="w-full sm:w-auto sm:ml-auto" variant={manageMode ? "destructive" : "outline"}>
            <Link href={manageMode ? `?view=${view}&classroomId=${classroomId}&date=${date}&month=${month}#room-detail` : `?view=${view}&classroomId=${classroomId}&date=${date}&month=${month}&mode=manage#room-detail`}>
              <Settings2 className="h-4 w-4" />
              {manageMode ? "ออกจากโหมดจัดการ" : "เปิดโหมดแก้ไข/ล้างข้อมูล"}
            </Link>
          </Button>
        ) : null}
      </div>
        </CardContent>
      </Card>
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <Button asChild className="w-full sm:w-auto" variant="outline">
          <Link href={`/reports/export/student-attendance.csv?view=${view}&classroomId=${classroomId}&date=${date}&month=${month}`}>Export Excel</Link>
        </Button>
        {view === "daily" ? (
          <>
            {user.role !== "teacher" ? <PdfExportButton enabled params={{ date }} report="studentDay" /> : null}
            <PdfExportButton enabled params={{ classroomId, date }} report="studentRoomDay" />
          </>
        ) : (
          <PdfExportButton params={{ classroomId, month }} report="studentRoom" />
        )}
      </div>
      <Card><CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between"><CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" />รายบุคคล</CardTitle>{manageMode && view === "daily" ? <Button asChild className="w-full sm:w-auto" variant="outline"><Link href={`/homeroom?classroomId=${classroomId}&date=${date}`}>แก้ไขข้อมูล</Link></Button> : null}</CardHeader><CardContent>
        <AttendancePersonMobileList classroomId={classroomId} month={month} people={pagedPeople} view={view} />
        <div className="hidden overflow-x-auto rounded-md border md:block">
          <Table><TableHeader><TableRow><TableHead>เลขที่</TableHead><TableHead>ชื่อ-สกุล</TableHead>{view === "daily" ? <><TableHead>สถานะ</TableHead><TableHead>หมายเหตุ</TableHead></> : <><TableHead>มา</TableHead><TableHead>สาย</TableHead><TableHead>ลา</TableHead><TableHead>ขาด</TableHead><TableHead>อัตรามาเรียน</TableHead></>}</TableRow></TableHeader><TableBody>{pagedPeople.map((person) => <TableRow key={person.id}><TableCell>{person.student_number ?? "-"}</TableCell><TableCell><Link className="inline-flex min-h-11 items-center font-medium hover:underline" href={`/reports/attendance/students/${person.id}?classroomId=${classroomId}&month=${month}`}>{person.fullname}</Link></TableCell>{view === "daily" ? <><TableCell><StatusBadge status={person.status ?? "ยังไม่ยืนยัน"} /></TableCell><TableCell>{person.note ?? "-"}</TableCell></> : <><TableCell>{person.present_count}</TableCell><TableCell>{person.late_count}</TableCell><TableCell>{person.leave_count}</TableCell><TableCell>{person.absent_count}</TableCell><TableCell>{person.total_count ? `${Math.round(((Number(person.present_count)+Number(person.late_count))/Number(person.total_count))*100)}%` : "-"}</TableCell></>}</TableRow>)}</TableBody></Table>
        </div>
        <PaginationControls
          currentPage={page}
          pageSize={PAGE_SIZE}
          params={params}
          pathname="/reports/attendance"
          total={peopleTotal}
        />
      </CardContent></Card>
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
      <p className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarRange className="h-4 w-4" />รายเดือนคำนวณจากรอบเช็คชื่อที่ถูกยืนยันในเดือนที่เลือก</p>
      </section>
    </div>
  );
}

function SummaryMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border bg-white px-4 py-3">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}
