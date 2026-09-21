import { homeroomRosterQuery } from "@/lib/homeroom-roster-query";
import type { RowDataPacket } from "mysql2";
import { CalendarDays, LockKeyhole, UsersRound } from "lucide-react";

import { HomeroomAttendanceForm, type HomeroomStudent } from "@/components/homeroom-attendance-form";
import { ThaiDateInput } from "@/components/thai-date-input";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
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
         WHERE :attendanceDate BETWEEN ay.starts_on AND ay.ends_on
         ORDER BY c.class_level,c.room`
      : `SELECT c.id,c.name
         FROM classrooms c
         INNER JOIN classroom_advisors ca ON ca.classroom_id=c.id
         INNER JOIN academic_years ay ON ay.id=c.academic_year_id
         WHERE ay.is_active=TRUE AND ca.teacher_user_id=:userId
         ORDER BY c.class_level,c.room`,
    user.role === "admin" ? { attendanceDate } : { userId: user.id },
  );

  const requestedId = Number(params?.classroomId);
  const classroom = requestedId ? classrooms.find((item) => item.id === requestedId) : classrooms[0];
  const classroomId = classroom?.id ?? 0;

  const [students] = classroomId
    ? await db.execute<StudentRow[]>(
        homeroomRosterQuery(),
        { classroomId, attendanceDate, today: now.date },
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
  const isHistorical = attendanceDate !== now.date;

  if (!classroomId) {
    return (
      <div className="campus-operation space-y-6">
        <PageHeader
          description={formatThaiDate(attendanceDate)}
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
    <div className="campus-operation space-y-6">
      <PageHeader
        actions={
          <StatusBadge
            status={locked
              ? "ปิดแก้ไขแล้ว"
              : submitted
                ? user.role === "admin"
                  ? isHistorical ? "บันทึกแล้ว · ข้อมูลย้อนหลัง" : "ยืนยันแล้ว · ผู้ดูแลแก้ไขได้"
                  : `ยืนยันแล้ว แก้ได้ถึง ${cutoff} น.`
                : isHistorical ? "ยังไม่มีข้อมูลในวันที่เลือก" : "ยังไม่ยืนยัน"}
          />
        }
        description={
          <span className="inline-flex items-center gap-2">
            <CalendarDays className="h-4 w-4" />
            {formatThaiDate(attendanceDate)} · ห้อง {classroom?.name ?? "-"}
          </span>
        }
        title="เช็คชื่อนักเรียนประจำวัน"
      />

      {user.role === "admin" || classrooms.length > 1 ? (
        <FilterToolbar label="เลือกห้องและวันที่เช็คชื่อ">
          <form className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-end">
            <label className="space-y-1.5 text-sm font-medium">
              <span>ห้องเรียน</span>
              <Select name="classroomId" defaultValue={String(classroomId)}>
                {classrooms.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </Select>
            </label>
            {user.role === "admin" ? (
              <label className="space-y-1.5 text-sm font-medium">
                <span>วันที่เช็คชื่อ</span>
                <ThaiDateInput name="date" defaultValue={attendanceDate} />
              </label>
            ) : null}
            <SubmitButton className={user.role === "admin" ? "w-full" : "sm:col-span-2 sm:w-fit"} pendingText="กำลังเปิดข้อมูล" variant="outline">เปิดข้อมูล</SubmitButton>
          </form>
        </FilterToolbar>
      ) : null}

      {locked ? (
        <div className="flex gap-3 rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm text-warning-foreground">
          <LockKeyhole className="h-5 w-5 shrink-0 text-warning" />
          <p>ข้อมูลของวันนี้ปิดแก้ไขหลังเวลา {cutoff} น. หากต้องการแก้ไข กรุณาแจ้งผู้ดูแลระบบ</p>
        </div>
      ) : null}

      <HomeroomAttendanceForm
        attendanceDate={attendanceDate}
        classroomId={classroomId}
        disabled={locked || Boolean(holiday)}
        editReasonRequired={user.role === "admin" && submitted}
        holidayTitle={holiday?.title ? String(holiday.title) : null}
        isHistorical={isHistorical}
        locked={locked}
        students={students}
        submitted={submitted}
      />
    </div>
  );
}
