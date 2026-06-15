import type { RowDataPacket } from "mysql2";
import { CalendarDays, LockKeyhole, Save } from "lucide-react";

import { saveHomeroomAttendance } from "@/actions/attendance";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate, isWeekend, timeToMinutes } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type StudentRow = RowDataPacket & {
  id: number; student_code: string; prefix: string; firstname: string; lastname: string;
  student_number: number | null; attendance_status: "มาเรียน" | "สาย" | "ลาป่วย" | "ลากิจ" | "ขาด";
};
type ClassroomRow = RowDataPacket & { id: number; name: string };

type Props = { searchParams?: Promise<{ classroomId?: string; date?: string }> };

export default async function HomeroomPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher"]);
  const params = await searchParams;
  const now = bangkokNow();
  const attendanceDate = user.role === "admin" && /^\d{4}-\d{2}-\d{2}$/.test(params?.date ?? "")
    ? String(params?.date)
    : now.date;
  const [classrooms] = await db.execute<ClassroomRow[]>(
    user.role === "admin"
      ? `SELECT c.id, c.name FROM classrooms c INNER JOIN academic_years ay ON ay.id=c.academic_year_id
         WHERE ay.is_active=TRUE ORDER BY c.class_level,c.room`
      : `SELECT c.id, c.name FROM classrooms c INNER JOIN classroom_advisors ca ON ca.classroom_id=c.id
         INNER JOIN academic_years ay ON ay.id=c.academic_year_id
         WHERE ay.is_active=TRUE AND ca.teacher_user_id=:userId ORDER BY c.class_level,c.room`,
    user.role === "admin" ? {} : { userId: user.id },
  );
  const requestedId = Number(params?.classroomId);
  const classroom = classrooms.find((item) => item.id === requestedId) ?? classrooms[0];
  const classroomId = classroom?.id ?? 0;
  const [students] = classroomId
    ? await db.execute<StudentRow[]>(
        `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,se.student_number,
          COALESCE(sar.status,'มาเรียน') attendance_status
         FROM student_enrollments se INNER JOIN students s ON s.id=se.student_id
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
        `SELECT id,status,submitted_at FROM student_attendance_sessions
         WHERE classroom_id=:classroomId AND attendance_date=:date LIMIT 1`,
        { classroomId, date: attendanceDate },
      )
    : [[] as RowDataPacket[], []];
  const [settings] = await db.execute<RowDataPacket[]>(
    `SELECT setting_value FROM system_settings WHERE setting_key='student_attendance_edit_cutoff' LIMIT 1`,
  );
  const cutoff = String(settings[0]?.setting_value ?? "12:00");
  const [calendarDays] = await db.execute<RowDataPacket[]>(`SELECT day_type,title FROM school_calendar WHERE calendar_date=:date LIMIT 1`,{date:attendanceDate});
  const calendarDay = calendarDays[0];
  const holiday = calendarDay?.day_type === "holiday" ? calendarDay : !calendarDay && isWeekend(attendanceDate) ? { title: "วันหยุดสุดสัปดาห์" } : null;
  const submitted = sessions.length > 0;
  const locked = user.role === "teacher" && submitted && now.minutes >= timeToMinutes(cutoff);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-[#39766b]">รอบเช็คชื่อ</p>
          <h2 className="mt-1 text-2xl font-semibold">เช็คชื่อนักเรียนประจำวัน</h2>
          <p className="mt-1 flex items-center gap-2 text-muted-foreground">
            <CalendarDays className="h-4 w-4" /> {formatThaiDate(attendanceDate)} · ห้อง {classroom?.name ?? "-"}
          </p>
        </div>
        <span className={`w-fit rounded-md px-3 py-1.5 text-sm font-medium ${locked ? "bg-slate-100 text-slate-700" : submitted ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
          {locked ? "ปิดแก้ไขแล้ว" : submitted ? `ยืนยันแล้ว แก้ได้ถึง ${cutoff} น.` : "ยังไม่ยืนยัน"}
        </span>
      </section>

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

      <form action={saveHomeroomAttendance}>
        <input name="classroomId" type="hidden" value={classroomId} />
        <input name="attendanceDate" type="hidden" value={attendanceDate} />
        <Card>
          <CardHeader>
            <CardTitle>รายชื่อนักเรียน {students.length} คน</CardTitle>
            <CardDescription>ค่าเริ่มต้นเป็นมาเรียน ปรับเฉพาะนักเรียนที่สาย ลา หรือขาด</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <Table>
              <TableHeader><TableRow><TableHead className="w-12">เลขที่</TableHead><TableHead className="hidden sm:table-cell">เลขประจำตัว</TableHead><TableHead>ชื่อ-สกุล</TableHead><TableHead className="w-28 sm:w-44">สถานะ</TableHead></TableRow></TableHeader>
              <TableBody>{students.map((student) => (
                <TableRow key={student.id}>
                  <TableCell>{student.student_number ?? "-"}</TableCell>
                  <TableCell className="hidden sm:table-cell">{student.student_code}</TableCell>
                  <TableCell>{student.prefix}{student.firstname} {student.lastname}</TableCell>
                  <TableCell><Select disabled={locked || Boolean(holiday)} name={`status:${student.id}`} defaultValue={student.attendance_status} aria-label={`สถานะของ ${student.firstname}`}>
                    <option>มาเรียน</option><option>สาย</option><option>ลาป่วย</option><option>ลากิจ</option><option>ขาด</option>
                  </Select></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
            {user.role === "admin" && submitted ? (
              <div className="space-y-2"><label className="text-sm font-medium" htmlFor="editReason">เหตุผลที่แก้ไข</label><Input id="editReason" name="editReason" required placeholder="ระบุเหตุผลสำหรับ Audit log" /></div>
            ) : null}
            <SubmitButton disabled={locked || Boolean(holiday) || students.length === 0} pendingText="กำลังบันทึก" size="lg">
              <Save className="h-5 w-5" /> {submitted ? "บันทึกการแก้ไข" : "ยืนยันการเช็คชื่อ"}
            </SubmitButton>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
