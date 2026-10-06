import type { RowDataPacket } from "mysql2";
import Link from "next/link";
import { notFound } from "next/navigation";

import { StudentAttendanceEditActionForm } from "@/components/admin-attendance-forms";
import { ProfilePhoto } from "@/components/profile-photo";
import { Button } from "@/components/ui/button";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { Input } from "@/components/ui/input";
import { MetricStrip } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate, monthRange, normalizeMonthInput } from "@/lib/school-time";
import { countsAsAttended } from "@/lib/student-attendance";
import { hasTeacherPermissions } from "@/lib/staff-role";

type Props = {
  params: Promise<{ studentId: string }>;
  searchParams?: Promise<{ classroomId?: string; month?: string }>;
};

type History = RowDataPacket & {
  id: number;
  attendance_date: string;
  status: string;
  note: string | null;
};

function HistoryMobileList({ history, isAdmin }: { history: History[]; isAdmin: boolean }) {
  if (!history.length) {
    return (
      <div className="rounded-md border bg-muted px-4 py-8 text-center text-sm text-muted-foreground md:hidden">
        ไม่พบประวัติการมาเรียนในเดือนนี้
      </div>
    );
  }

  return (
    <div className="divide-y overflow-hidden rounded-lg border bg-card md:hidden">
      {history.map((item) => (
        <div className="p-3 sm:p-4" key={item.id}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{formatThaiDate(item.attendance_date)}</p>
              <p className="mt-1 text-sm text-muted-foreground">{item.note ?? "ไม่มีหมายเหตุ"}</p>
            </div>
            <StatusBadge status={item.status} />
          </div>

          {isAdmin ? (
            <details className="mt-3 rounded-md border bg-white p-3">
              <summary className="cursor-pointer text-sm font-medium text-muted-foreground">แก้ไขรายการนี้</summary>
              <StudentAttendanceEditActionForm
                className="mt-3"
                note={item.note}
                recordId={item.id}
                stacked
                status={item.status}
              />
            </details>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export default async function StudentAttendancePage({ params, searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const { studentId } = await params;
  const query = await searchParams;
  const id = Number(studentId);
  let classroomId = Number(query?.classroomId);

  if (!classroomId) {
    const [current] = await db.execute<RowDataPacket[]>(
      `SELECT se.classroom_id
       FROM student_enrollments se
       INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
       WHERE se.student_id=:id
       LIMIT 1`,
      { id },
    );
    classroomId = Number(current[0]?.classroom_id);
  }

  const month = normalizeMonthInput(query?.month) ?? bangkokNow().date.slice(0, 7);
  const selectedMonthRange = monthRange(month)!;

  if (hasTeacherPermissions(user.role)) {
    const [access] = await db.execute<RowDataPacket[]>(
      `SELECT 1
       FROM classroom_advisors
       WHERE classroom_id=:classroomId AND teacher_user_id=:userId
       LIMIT 1`,
      { classroomId, userId: user.id },
    );
    if (!access.length) notFound();
  }

  const [students] = await db.execute<RowDataPacket[]>(
    `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,c.name classroom_name
     FROM students s
     INNER JOIN classrooms c ON c.id=:classroomId
     LEFT JOIN student_enrollments se ON se.student_id=s.id
       AND se.classroom_id=c.id AND se.academic_year_id=c.academic_year_id
       AND (se.enrolled_at IS NULL OR se.enrolled_at<:monthEnd)
       AND (se.exited_at IS NULL OR se.exited_at>:monthStart)
     WHERE s.id=:id
       AND (se.id IS NOT NULL OR EXISTS (
         SELECT 1 FROM student_enrollment_history enrollment_history
         WHERE enrollment_history.student_id=s.id AND enrollment_history.classroom_id=c.id
           AND enrollment_history.academic_year_id=c.academic_year_id
           AND enrollment_history.enrolled_at<:monthEnd
           AND enrollment_history.exited_at>:monthStart
       ) OR EXISTS (
         SELECT 1
         FROM student_attendance_records historical_sar
         INNER JOIN student_attendance_sessions historical_sas ON historical_sas.id=historical_sar.session_id
         WHERE historical_sar.student_id=s.id AND historical_sas.classroom_id=c.id
           AND historical_sas.academic_year_id=c.academic_year_id
           AND historical_sas.attendance_date >= :monthStart
           AND historical_sas.attendance_date < :monthEnd
           AND historical_sas.status IN ('submitted','locked')
       ))
     LIMIT 1`,
    { classroomId, id, monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
  );
  const student = students[0];
  if (!student) notFound();

  const [history] = await db.execute<History[]>(
    `SELECT sar.id,DATE_FORMAT(sas.attendance_date,'%Y-%m-%d') attendance_date,sar.status,sar.note
     FROM student_attendance_records sar
     INNER JOIN student_attendance_sessions sas ON sas.id=sar.session_id
     WHERE sar.student_id=:id
       AND sas.classroom_id=:classroomId
       AND sas.attendance_date >= :monthStart
       AND sas.attendance_date < :monthEnd
       AND sas.status IN ('submitted','locked')
     ORDER BY sas.attendance_date DESC`,
    { classroomId, id, monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
  );

  const count = (statuses: string[]) => history.filter((item) => statuses.includes(item.status)).length;
  const attended = history.filter((item) => countsAsAttended(item.status)).length;
  const rate = history.length ? Math.round((attended / history.length) * 100) : null;
  const isAdmin = user.role === "admin";

  return (
    <div className="campus-report space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <ProfilePhoto code={student.student_code} name={`${student.prefix}${student.firstname} ${student.lastname}`} personType="students" size="lg" fit="contain" priority />
        <PageHeader
          actions={isAdmin ? (
            <Button asChild variant="outline">
              <Link href={`/people/students/${id}`}>เปิดข้อมูลนักเรียนทั้งหมด</Link>
            </Button>
          ) : undefined}
          className="min-w-0 flex-1"
          description={`เลขประจำตัว ${student.student_code} · ห้อง ${student.classroom_name}`}
          title={`${student.prefix}${student.firstname} ${student.lastname}`}
        />
      </div>

      <FilterToolbar label="เลือกเดือนประวัติการมาเรียน">
        <form className="grid gap-2 sm:max-w-md sm:grid-cols-[1fr_auto]">
          <input name="classroomId" type="hidden" value={classroomId} />
          <label className="sr-only" htmlFor="student-attendance-month">เดือนที่ต้องการดู</label>
          <Input defaultValue={month} id="student-attendance-month" name="month" type="month" />
          <SubmitButton className="w-full" pendingText="กำลังเปิด" variant="outline">เปิดเดือน</SubmitButton>
        </form>
      </FilterToolbar>

      <MetricStrip
        className="sm:grid-cols-3 xl:grid-cols-8"
        items={[
          { label: "บันทึก", unit: "วัน", value: history.length },
          { label: "มาเรียน", unit: "วัน", value: count(["มาเรียน"]) },
          { label: "กิจกรรม", unit: "วัน", value: count(["กิจกรรม"]) },
          { label: "ขออนุญาตเข้าสาย", unit: "วัน", value: count(["ขออนุญาตเข้าสาย"]) },
          { label: "สาย", unit: "วัน", value: count(["สาย"]) },
          { label: "ลา", unit: "วัน", value: count(["ลาป่วย", "ลากิจ"]) },
          { label: "ขาด", unit: "วัน", value: count(["ขาด"]) },
          { label: "อัตรามาเรียน", value: rate === null ? "—" : `${rate}%` },
        ]}
      />

      <section aria-labelledby="attendance-history-heading" className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold" id="attendance-history-heading">ประวัติการมาเรียน</h2>
            <p className="mt-1 text-sm text-muted-foreground">รายละเอียดสถานะและหมายเหตุประจำเดือน {month}</p>
          </div>
          <HistoryMobileList history={history} isAdmin={isAdmin} />
          <div className="hidden md:block">
            <Table className="min-w-[760px]" scrollLabel={`ประวัติการมาเรียนของ ${student.firstname} เดือน ${month}`}>
              <TableHeader>
                <TableRow>
                  <TableHead>วันที่</TableHead>
                  <TableHead>สถานะ</TableHead>
                  <TableHead>หมายเหตุ</TableHead>
                  {isAdmin ? <TableHead>แก้ไข</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{formatThaiDate(item.attendance_date)}</TableCell>
                    <TableCell><StatusBadge status={item.status} /></TableCell>
                    <TableCell>{item.note ?? "-"}</TableCell>
                    {isAdmin ? (
                      <TableCell>
                        <StudentAttendanceEditActionForm
                          note={item.note}
                          recordId={item.id}
                          status={item.status}
                        />
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
      </section>
    </div>
  );
}
