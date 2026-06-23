import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { CalendarRange, Users } from "lucide-react";

import { ClassAttendanceResetActionForm } from "@/components/admin-attendance-forms";
import { AttendanceOverviewChartLoader } from "@/components/attendance-overview-chart-loader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type ClassroomRow = RowDataPacket & { id: number; name: string };
type OverviewRow = RowDataPacket & { id:number;name:string;student_count:number;session_id:number|null;present_count:number;late_count:number;leave_count:number;absent_count:number };
type SummaryRow = RowDataPacket & { status: string; count: number };
type PersonRow = RowDataPacket & {
  id: number; student_number: number | null; student_code: string; fullname: string;
  status: string | null; present_count: number; late_count: number; leave_count: number; absent_count: number; total_count: number;
};
type Props = { searchParams?: Promise<{ classroomId?: string; date?: string; mode?: string; month?: string; view?: string }> };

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
          <div className="rounded-md border bg-surface p-4" key={person.id}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <Link className="font-semibold hover:underline" href={`/reports/attendance/students/${person.id}?classroomId=${classroomId}&month=${month}`}>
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
          </div>
        );
      })}
    </div>
  );
}

export default async function AttendanceReportPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const params = await searchParams;
  const today = bangkokNow().date;
  const view = params?.view === "monthly" ? "monthly" : "daily";
  const manageMode = user.role === "admin" && params?.mode === "manage";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params?.date ?? "") ? String(params?.date) : today;
  const month = /^\d{4}-\d{2}$/.test(params?.month ?? "") ? String(params?.month) : today.slice(0, 7);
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
             WHERE sas.classroom_id=:classroomId AND DATE_FORMAT(sas.attendance_date,'%Y-%m')=:month GROUP BY sar.status`,
        view === "daily" ? { classroomId, date } : { classroomId, month },
      )
    : [[] as SummaryRow[], []];
  const counts = Object.fromEntries(summary.map((item) => [item.status, Number(item.count)]));
  const [people] = classroomId
    ? await db.execute<PersonRow[]>(
        view === "daily"
          ? `SELECT s.id,se.student_number,s.student_code,CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,sar.status,
             0 present_count,0 late_count,0 leave_count,0 absent_count,0 total_count
             FROM student_enrollments se INNER JOIN students s ON s.id=se.student_id
             INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
             LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=se.classroom_id AND sas.attendance_date=:date
             LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id AND sar.student_id=s.id
             WHERE se.classroom_id=:classroomId AND se.status='กำลังศึกษา' ORDER BY se.student_number`
          : `SELECT s.id,se.student_number,s.student_code,CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,NULL status,
             SUM(sar.status='มาเรียน') present_count,SUM(sar.status='สาย') late_count,
             SUM(sar.status IN ('ลาป่วย','ลากิจ')) leave_count,SUM(sar.status='ขาด') absent_count,
             COUNT(sar.id) total_count
             FROM student_enrollments se INNER JOIN students s ON s.id=se.student_id
             INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
             LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=se.classroom_id AND DATE_FORMAT(sas.attendance_date,'%Y-%m')=:month
             LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id AND sar.student_id=s.id
             WHERE se.classroom_id=:classroomId AND se.status='กำลังศึกษา'
             GROUP BY s.id,se.student_number,s.student_code,s.prefix,s.firstname,s.lastname ORDER BY se.student_number`,
        view === "daily" ? { classroomId, date } : { classroomId, month },
      )
    : [[] as PersonRow[], []];
  const total = Object.values(counts).reduce((sum, value) => sum + Number(value), 0);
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
      <section><p className="text-sm font-medium text-brand">ห้องที่ปรึกษา</p><h2 className="mt-1 text-2xl font-semibold">สรุปการมาเรียน</h2><p className="mt-1 text-muted-foreground">ห้อง {classroom?.name ?? "-"} · {view === "daily" ? formatThaiDate(date) : `เดือน ${month}`}</p></section>
      {overviewChart.length ? <Card><CardHeader><CardTitle>ภาพรวมทุกห้อง</CardTitle><p className="text-sm text-muted-foreground">เลื่อนเมาส์เพื่อดูตัวเลข หรือคลิกแท่งกราฟเพื่อเปิดรายละเอียดรายห้อง</p></CardHeader><CardContent><AttendanceOverviewChartLoader data={overviewChart} date={date} /></CardContent></Card>:null}
      <section className="scroll-mt-24 space-y-4" id="room-detail">
      <div className="rounded-lg border bg-white px-4 py-3 ring-1 ring-inset ring-brand-soft-hover">
        <p className="text-sm text-muted-foreground">รายละเอียดห้องที่เลือก</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <p className="text-lg font-semibold">{classroom?.name ?? "-"}</p>
          <p className="text-sm text-muted-foreground">{view === "daily" ? formatThaiDate(date) : `เดือน ${month}`}</p>
        </div>
      </div>
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <Button asChild variant={view === "daily" ? "default" : "outline"}><Link href={`?view=daily&classroomId=${classroomId}&date=${date}${manageMode ? "&mode=manage" : ""}#room-detail`}>รายวัน</Link></Button>
        <Button asChild variant={view === "monthly" ? "default" : "outline"}><Link href={`?view=monthly&classroomId=${classroomId}&month=${month}${manageMode ? "&mode=manage" : ""}#room-detail`}>รายเดือน</Link></Button>
        {user.role === "admin" ? (
          <Button asChild variant={manageMode ? "destructive" : "outline"}>
            <Link href={manageMode ? `?view=${view}&classroomId=${classroomId}&date=${date}&month=${month}#room-detail` : `?view=${view}&classroomId=${classroomId}&date=${date}&month=${month}&mode=manage#room-detail`}>
              {manageMode ? "ออกจากโหมดจัดการ" : "โหมดจัดการข้อมูล"}
            </Link>
          </Button>
        ) : null}
      </div>
      <form className="grid gap-3 rounded-lg border bg-white p-4 sm:grid-cols-[1fr_180px_auto]">
        <input type="hidden" name="view" value={view} />
        {manageMode ? <input type="hidden" name="mode" value="manage" /> : null}
        <Select name="classroomId" defaultValue={String(classroomId)}>{classrooms.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
        <Input name={view === "daily" ? "date" : "month"} type={view === "daily" ? "date" : "month"} defaultValue={view === "daily" ? date : month} />
        <SubmitButton className="w-full" pendingText="กำลังเปิดรายงาน" variant="outline">เปิดรายงาน</SubmitButton>
      </form>
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <Button asChild className="w-full sm:w-auto" variant="outline">
          <Link href={`/reports/export/student-attendance.csv?view=${view}&classroomId=${classroomId}&date=${date}&month=${month}`}>Export Excel</Link>
        </Button>
        <Button asChild className="w-full sm:w-auto" variant="outline">
          <Link href={`/reports/print/student-attendance?view=${view}&classroomId=${classroomId}&date=${date}&month=${month}`}>พิมพ์ / PDF</Link>
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[['ทั้งหมด',total],['มาเรียน',counts['มาเรียน']??0],['สาย',counts['สาย']??0],['ลา',(counts['ลาป่วย']??0)+(counts['ลากิจ']??0)],['ขาด',counts['ขาด']??0]].map(([label,value]) => <Card key={String(label)}><CardContent className="p-4 sm:p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p></CardContent></Card>)}
      </div>
      <Card><CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between"><CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" />รายบุคคล</CardTitle>{manageMode && view === "daily" ? <Button asChild className="w-full sm:w-auto" variant="outline"><Link href={`/homeroom?classroomId=${classroomId}&date=${date}`}>แก้ไขข้อมูล</Link></Button> : null}</CardHeader><CardContent>
        <AttendancePersonMobileList classroomId={classroomId} month={month} people={people} view={view} />
        <div className="hidden overflow-x-auto rounded-md border md:block">
          <Table><TableHeader><TableRow><TableHead>เลขที่</TableHead><TableHead>ชื่อ-สกุล</TableHead>{view === "daily" ? <TableHead>สถานะ</TableHead> : <><TableHead>มา</TableHead><TableHead>สาย</TableHead><TableHead>ลา</TableHead><TableHead>ขาด</TableHead><TableHead>อัตรามาเรียน</TableHead></>}</TableRow></TableHeader><TableBody>{people.map((person) => <TableRow key={person.id}><TableCell>{person.student_number ?? "-"}</TableCell><TableCell><Link className="font-medium hover:underline" href={`/reports/attendance/students/${person.id}?classroomId=${classroomId}&month=${month}`}>{person.fullname}</Link></TableCell>{view === "daily" ? <TableCell><StatusBadge status={person.status ?? "ยังไม่ยืนยัน"} /></TableCell> : <><TableCell>{person.present_count}</TableCell><TableCell>{person.late_count}</TableCell><TableCell>{person.leave_count}</TableCell><TableCell>{person.absent_count}</TableCell><TableCell>{person.total_count ? `${Math.round(((Number(person.present_count)+Number(person.late_count))/Number(person.total_count))*100)}%` : "-"}</TableCell></>}</TableRow>)}</TableBody></Table>
        </div>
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
