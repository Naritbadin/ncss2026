import type { RowDataPacket } from "mysql2";
import { CalendarDays, LockKeyhole, UsersRound } from "lucide-react";

import { HomeroomAttendanceForm, type HomeroomStudent } from "@/components/homeroom-attendance-form";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate, isWeekend, normalizeDateInput, timeToMinutes } from "@/lib/school-time";
import { hasTeacherPermissions } from "@/lib/staff-role";

export const dynamic = "force-dynamic";

type StudentRow = RowDataPacket & HomeroomStudent;
type ClassroomRow = RowDataPacket & { id: number; name: string };
type Props = { searchParams?: Promise<{ classroomId?: string; date?: string }> };

export default async function HomeroomPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "trainee"]);
  const params = await searchParams;
  const now = bangkokNow();
  const attendanceDate = user.role === "admin" ? normalizeDateInput(params?.date) ?? now.date : now.date;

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
                COALESCE(sar.status,'มาเรียน') attendance_status,sar.note attendance_note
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

  const [[settings], [calendarDays]] = await Promise.all([
    db.execute<RowDataPacket[]>(
      `SELECT setting_value FROM system_settings WHERE setting_key='student_attendance_edit_cutoff' LIMIT 1`,
    ),
    db.execute<RowDataPacket[]>(
      `SELECT day_type,title FROM school_calendar WHERE calendar_date=:date LIMIT 1`,
      { date: attendanceDate },
    ),
  ]);

  const cutoff = String(settings[0]?.setting_value ?? "12:00");
  const calendarDay = calendarDays[0];
  const holiday = calendarDay?.day_type === "holiday"
    ? calendarDay
    : !calendarDay && isWeekend(attendanceDate)
      ? { title: "วันหยุดสุดสัปดาห์" }
      : null;
  const submitted = sessions.length > 0;
  const locked = hasTeacherPermissions(user.role) && submitted && now.minutes >= timeToMinutes(cutoff);

  if (!classroomId) {
    return (
      <div className="space-y-6">
        <PageHeader
          description={formatThaiDate(attendanceDate)}
          eyebrow="รอบเช็คชื่อ"
          title="เช็คชื่อนักเรียนประจำวัน"
        />
        <EmptyState
          description={
            hasTeacherPermissions(user.role)
              ? "หากต้องการเช็คชื่อ กรุณาให้ผู้ดูแลระบบกำหนดห้องที่ปรึกษาให้ก่อน"
              : "กรุณาสร้างห้องเรียนในเมนูข้อมูลหลักหรือปีการศึกษา"
          }
          icon={UsersRound}
          title={hasTeacherPermissions(user.role) ? "ยังไม่มีห้องที่ปรึกษา" : "ยังไม่มีห้องเรียนในปีปัจจุบัน"}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <StatusBadge
            status={locked ? "ปิดแก้ไขแล้ว" : submitted ? `ยืนยันแล้ว แก้ได้ถึง ${cutoff} น.` : "ยังไม่ยืนยัน"}
          />
        }
        description={
          <span className="inline-flex items-center gap-2">
            <CalendarDays className="h-4 w-4" />
            {formatThaiDate(attendanceDate)} · ห้อง {classroom?.name ?? "-"}
          </span>
        }
        eyebrow="รอบเช็คชื่อ"
        title="เช็คชื่อนักเรียนประจำวัน"
      />

      {user.role === "admin" ? (
        <form className="grid gap-3 rounded-lg border bg-white p-4 sm:grid-cols-[1fr_180px_auto]">
          <Select aria-label="ห้องเรียน" name="classroomId" defaultValue={String(classroomId)}>
            {classrooms.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </Select>
          <Input aria-label="วันที่เช็คชื่อ" name="date" type="date" defaultValue={attendanceDate} />
          <SubmitButton pendingText="กำลังเปิดข้อมูล" variant="outline">เปิดข้อมูล</SubmitButton>
        </form>
      ) : null}

      {locked ? (
        <div className="flex gap-3 rounded-lg border bg-white p-4 text-sm text-muted-foreground">
          <LockKeyhole className="h-5 w-5 shrink-0" />
          <p>ข้อมูลของวันนี้ปิดแก้ไขหลังเวลา {cutoff} น. หากต้องการแก้ไข กรุณาแจ้งผู้ดูแลระบบ</p>
        </div>
      ) : null}

      <HomeroomAttendanceForm
        attendanceDate={attendanceDate}
        classroomId={classroomId}
        disabled={locked || Boolean(holiday)}
        editReasonRequired={user.role === "admin" && submitted}
        holidayTitle={holiday?.title ? String(holiday.title) : null}
        locked={locked}
        students={students}
        submitted={submitted}
      />
    </div>
  );
}
