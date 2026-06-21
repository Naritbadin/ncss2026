import type { RowDataPacket } from "mysql2";
import { CalendarDays, LockKeyhole, Save, UsersRound } from "lucide-react";

import { saveHomeroomAttendance } from "@/actions/attendance";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate, isWeekend, timeToMinutes } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type StudentRow = RowDataPacket & {
  attendance_status: "มาเรียน" | "สาย" | "ลาป่วย" | "ลากิจ" | "ขาด";
  firstname: string;
  id: number;
  lastname: string;
  prefix: string;
  student_code: string;
  student_number: number | null;
};

type ClassroomRow = RowDataPacket & { id: number; name: string };
type Props = { searchParams?: Promise<{ classroomId?: string; date?: string }> };

const statuses = ["มาเรียน", "สาย", "ลาป่วย", "ลากิจ", "ขาด"];

export default async function HomeroomPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher"]);
  const params = await searchParams;
  const now = bangkokNow();
  const attendanceDate = user.role === "admin" && /^\d{4}-\d{2}-\d{2}$/.test(params?.date ?? "")
    ? String(params?.date)
    : now.date;
  const [classrooms] = await db.execute<ClassroomRow[]>(
    user.role === "admin"
      ? `SELECT c.id,c.name
         FROM classrooms c
         INNER JOIN academic_years ay ON ay.id=c.academic_year_id
         WHERE ay.is_active=TRUE
         ORDER BY c.class_level,c.room`
      : `SELECT c.id,c.name
         FROM classrooms c
         INNER JOIN classroom_advisors ca ON ca.classroom_id=c.id
         INNER JOIN academic_years ay ON ay.id=c.academic_year_id
         WHERE ay.is_active=TRUE AND ca.teacher_user_id=:userId
         ORDER BY c.class_level,c.room`,
    user.role === "admin" ? {} : { userId: user.id },
  );
  const requestedId = Number(params?.classroomId);
  const classroom = classrooms.find((item) => item.id === requestedId) ?? classrooms[0];
  const classroomId = classroom?.id ?? 0;
  const [students] = classroomId
    ? await db.execute<StudentRow[]>(
        `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,se.student_number,
                COALESCE(sar.status,'มาเรียน') attendance_status
         FROM student_enrollments se
         INNER JOIN students s ON s.id=se.student_id
         INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
         LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=se.classroom_id AND sas.attendance_date=:date
         LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id AND sar.student_id=s.id
         WHERE se.classroom_id=:classroomId AND se.status='กำลังศึกษา' AND s.deleted_at IS NULL
         ORDER BY se.student_number,s.student_code`,
        { classroomId, date: attendanceDate },
      )
    : [[] as StudentRow[], []];
  const [sessions] = classroomId
    ? await db.execute<RowDataPacket[]>(
        `SELECT id,status,submitted_at
         FROM student_attendance_sessions
         WHERE classroom_id=:classroomId AND attendance_date=:date
         LIMIT 1`,
        { classroomId, date: attendanceDate },
      )
    : [[] as RowDataPacket[], []];
  const [settings] = await db.execute<RowDataPacket[]>(
    `SELECT setting_value FROM system_settings WHERE setting_key='student_attendance_edit_cutoff' LIMIT 1`,
  );
  const [calendarDays] = await db.execute<RowDataPacket[]>(
    `SELECT day_type,title FROM school_calendar WHERE calendar_date=:date LIMIT 1`,
    { date: attendanceDate },
  );
  const cutoff = String(settings[0]?.setting_value ?? "12:00");
  const calendarDay = calendarDays[0];
  const holiday = calendarDay?.day_type === "holiday"
    ? calendarDay
    : !calendarDay && isWeekend(attendanceDate)
      ? { title: "วันหยุดสุดสัปดาห์" }
      : null;
  const submitted = sessions.length > 0;
  const locked = user.role === "teacher" && submitted && now.minutes >= timeToMinutes(cutoff);
  const statusCounts = Object.fromEntries(statuses.map((status) => [status, students.filter((student) => student.attendance_status === status).length]));

  if (!classroomId) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="รอบเช็คชื่อ" title="เช็คชื่อนักเรียนประจำวัน" description={formatThaiDate(attendanceDate)} />
        <EmptyState
          icon={UsersRound}
          title={user.role === "teacher" ? "ยังไม่มีห้องที่ปรึกษา" : "ยังไม่มีห้องเรียนในปีปัจจุบัน"}
          description={user.role === "teacher" ? "หากต้องการเช็คชื่อ กรุณาให้ผู้ดูแลระบบกำหนดห้องที่ปรึกษาให้ก่อน" : "กรุณาสร้างห้องเรียนในเมนูข้อมูลหลักหรือปีการศึกษา"}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        description={<span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4" />{formatThaiDate(attendanceDate)} · ห้อง {classroom?.name ?? "-"}</span>}
        eyebrow="รอบเช็คชื่อ"
        title="เช็คชื่อนักเรียนประจำวัน"
        actions={<StatusBadge status={locked ? "ปิดแก้ไขแล้ว" : submitted ? `ยืนยันแล้ว แก้ได้ถึง ${cutoff} น.` : "ยังไม่ยืนยัน"} />}
      />

      {user.role === "admin" ? (
        <form className="grid gap-3 rounded-lg border bg-white p-4 sm:grid-cols-[1fr_180px_auto]">
          <Select name="classroomId" defaultValue={String(classroomId)}>
            {classrooms.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
          <Input name="date" type="date" defaultValue={attendanceDate} />
          <SubmitButton pendingText="กำลังเปิดข้อมูล" variant="outline">เปิดข้อมูล</SubmitButton>
        </form>
      ) : null}

      {locked ? (
        <div className="flex gap-3 rounded-lg border bg-white p-4 text-sm text-muted-foreground">
          <LockKeyhole className="h-5 w-5 shrink-0" />
          <p>ข้อมูลของวันนี้ปิดแก้ไขหลังเวลา {cutoff} น. หากต้องการแก้ไข กรุณาแจ้งผู้ดูแลระบบ</p>
        </div>
      ) : null}
      {holiday ? <div className="rounded-lg border bg-white p-4 text-sm text-muted-foreground">วันที่เลือกเป็นวันหยุด: {holiday.title ?? "วันหยุดของโรงเรียน"}</div> : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {statuses.map((status) => (
          <Card key={status}>
            <CardContent className="p-4 sm:p-4">
              <StatusBadge status={status} />
              <p className="mt-2 text-2xl font-semibold tabular-nums">{statusCounts[status] ?? 0}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <form action={saveHomeroomAttendance}>
        <input name="classroomId" type="hidden" value={classroomId} />
        <input name="attendanceDate" type="hidden" value={attendanceDate} />
        <Card>
          <CardHeader>
            <CardTitle>รายชื่อนักเรียน {students.length} คน</CardTitle>
            <CardDescription>ค่าเริ่มต้นคือมาเรียน ปรับเฉพาะนักเรียนที่สาย ลา หรือขาด แล้วกดยืนยันครั้งเดียว</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {students.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">เลขที่</TableHead>
                    <TableHead className="hidden sm:table-cell">รหัส</TableHead>
                    <TableHead>ชื่อ-สกุล</TableHead>
                    <TableHead className="w-36 sm:w-44">สถานะ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {students.map((student) => (
                    <TableRow key={student.id}>
                      <TableCell>{student.student_number ?? "-"}</TableCell>
                      <TableCell className="hidden sm:table-cell">{student.student_code}</TableCell>
                      <TableCell>{student.prefix}{student.firstname} {student.lastname}</TableCell>
                      <TableCell>
                        <Select disabled={locked || Boolean(holiday)} name={`status:${student.id}`} defaultValue={student.attendance_status} aria-label={`สถานะของ ${student.firstname}`}>
                          {statuses.map((status) => <option key={status}>{status}</option>)}
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyState title="ยังไม่มีนักเรียนในห้องนี้" description="ตรวจสอบการจัดห้องในเมนูทะเบียนกลางหรือปีการศึกษา" />
            )}
            {user.role === "admin" && submitted ? (
              <label className="space-y-1.5 text-sm font-medium">
                <span>เหตุผลที่แก้ไข</span>
                <Input name="editReason" required placeholder="ระบุเหตุผลสำหรับ Audit log" />
              </label>
            ) : null}
            <div className="sticky bottom-3 z-20 rounded-lg border bg-white p-3 shadow-sm md:static md:border-0 md:bg-transparent md:p-0 md:shadow-none">
              <SubmitButton
                className="w-full md:w-auto"
                disabled={locked || Boolean(holiday) || students.length === 0}
                pendingText="กำลังบันทึก"
                size="lg"
              >
                <Save className="h-5 w-5" />
                {submitted ? "บันทึกการแก้ไข" : "ยืนยันการเช็คชื่อ"}
              </SubmitButton>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
