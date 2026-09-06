import type { RowDataPacket } from "mysql2";

// impeccable-disable design-system-font-size: 12px is the intentional print-table size for fitting the official attendance sheet on paper.

import { PrintButton } from "@/components/print-button";
import { Card, CardContent } from "@/components/ui/card";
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
import { getSchoolProfile } from "@/lib/school-profile";
import { bangkokNow, formatThaiDate, monthRange, normalizeDateInput, normalizeMonthInput } from "@/lib/school-time";
import { hasTeacherPermissions } from "@/lib/staff-role";

type Props = { searchParams?: Promise<{ classroomId?: string; date?: string; month?: string; view?: string }> };
type Row = RowDataPacket & {
  classroom_name: string;
  student_number: number | null;
  student_code: string;
  fullname: string;
  note: string | null;
  status: string | null;
  activity_count: number;
  authorized_late_count: number;
  present_count: number;
  late_count: number;
  leave_count: number;
  absent_count: number;
  total_count: number;
};

function validDate(value?: string) {
  return normalizeDateInput(value) ?? bangkokNow().date;
}

function validMonth(value?: string) {
  return normalizeMonthInput(value) ?? bangkokNow().date.slice(0, 7);
}

export default async function StudentAttendancePrintPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const school = await getSchoolProfile();
  const params = await searchParams;
  const view = params?.view === "monthly" ? "monthly" : "daily";
  const date = validDate(params?.date);
  const month = validMonth(params?.month);
  const selectedMonthRange = monthRange(month)!;
  const classroomId = Number(params?.classroomId);
  const classroomFilter = Number.isInteger(classroomId) && classroomId > 0 ? "AND se.classroom_id=:classroomId" : "";
  const teacherFilter = hasTeacherPermissions(user.role)
    ? `INNER JOIN classroom_advisors ca ON ca.classroom_id=se.classroom_id AND ca.teacher_user_id=:userId`
    : "";
  const [rows] = await db.execute<Row[]>(
    view === "daily"
      ? `SELECT c.name classroom_name,se.student_number,s.student_code,CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,
                sar.status,sar.note,0 present_count,0 activity_count,0 authorized_late_count,0 late_count,0 leave_count,0 absent_count,0 total_count
         FROM student_enrollments se
         ${teacherFilter}
         INNER JOIN students s ON s.id=se.student_id
         INNER JOIN classrooms c ON c.id=se.classroom_id
         INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
         LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=se.classroom_id AND sas.attendance_date=:date
         LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id AND sar.student_id=s.id
         WHERE se.status='กำลังศึกษา' ${classroomFilter}
         ORDER BY c.class_level,c.room,se.student_number`
      : `SELECT c.name classroom_name,se.student_number,s.student_code,CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,
                NULL status,NULL note,SUM(sar.status='มาเรียน') present_count,SUM(sar.status='กิจกรรม') activity_count,
                SUM(sar.status='ขออนุญาตเข้าสาย') authorized_late_count,SUM(sar.status='สาย') late_count,
                SUM(sar.status IN ('ลาป่วย','ลากิจ')) leave_count,SUM(sar.status='ขาด') absent_count,COUNT(sar.id) total_count
         FROM student_enrollments se
         ${teacherFilter}
         INNER JOIN students s ON s.id=se.student_id
         INNER JOIN classrooms c ON c.id=se.classroom_id
         INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
         LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=se.classroom_id
           AND sas.attendance_date >= :monthStart
           AND sas.attendance_date < :monthEnd
           AND sas.status IN ('submitted','locked')
         LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id AND sar.student_id=s.id
         WHERE se.status='กำลังศึกษา' ${classroomFilter}
         GROUP BY c.name,c.class_level,c.room,se.student_number,s.student_code,s.prefix,s.firstname,s.lastname
         ORDER BY c.class_level,c.room,se.student_number`,
    {
      classroomId,
      date,
      monthEnd: selectedMonthRange.end,
      monthStart: selectedMonthRange.start,
      userId: user.id,
    },
  );

  return (
    <div className="space-y-4 bg-white text-black print:p-0">
      <style>{`@media print{.no-print{display:none!important} body{background:white!important} table{font-size:12px}}`}</style>
      <div className="no-print"><PrintButton /></div>
      <Card className="border bg-white shadow-none">
        <CardContent className="space-y-4 p-6">
          <header className="text-center">
            <p className="text-sm">{school.nameTh}</p>
            <h1 className="text-xl font-semibold">รายงานการมาเรียนนักเรียน</h1>
            <p className="text-sm">{view === "daily" ? formatThaiDate(date) : `เดือน ${month}`}</p>
          </header>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ห้อง</TableHead>
                <TableHead>เลขที่</TableHead>
                <TableHead>รหัส</TableHead>
                <TableHead>ชื่อ-สกุล</TableHead>
                {view === "daily" ? <><TableHead>สถานะ</TableHead><TableHead>หมายเหตุ</TableHead></> : <><TableHead>มาเรียน</TableHead><TableHead>กิจกรรม</TableHead><TableHead>ขอเข้าสาย</TableHead><TableHead>สาย</TableHead><TableHead>ลา</TableHead><TableHead>ขาด</TableHead><TableHead>รวม</TableHead></>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={`${row.classroom_name}-${row.student_code}`}>
                  <TableCell>{row.classroom_name}</TableCell>
                  <TableCell>{row.student_number ?? "-"}</TableCell>
                  <TableCell>{row.student_code}</TableCell>
                  <TableCell>{row.fullname}</TableCell>
                  {view === "daily" ? <><TableCell>{row.status ?? "ยังไม่ยืนยัน"}</TableCell><TableCell>{row.note ?? "-"}</TableCell></> : <><TableCell>{row.present_count}</TableCell><TableCell>{row.activity_count}</TableCell><TableCell>{row.authorized_late_count}</TableCell><TableCell>{row.late_count}</TableCell><TableCell>{row.leave_count}</TableCell><TableCell>{row.absent_count}</TableCell><TableCell>{row.total_count}</TableCell></>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
