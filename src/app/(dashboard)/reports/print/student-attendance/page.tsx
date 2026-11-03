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
import { nextCalendarDate } from "@/lib/calendar-event";
import { studentAttendanceReportQuery } from "@/lib/student-attendance-report-query";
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
  const [rows] = await db.execute<Row[]>(
    studentAttendanceReportQuery(view, hasTeacherPermissions(user.role)),
    {
      classroomId: Number.isInteger(classroomId) && classroomId > 0 ? classroomId : null,
      teacherUserId: user.id,
      rangeStart: view === "daily" ? date : selectedMonthRange.start,
      rangeEnd: view === "daily" ? nextCalendarDate(date) : selectedMonthRange.end,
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
                <TableHead>{view === "daily" ? "เลขที่" : "เลขที่ ณ สิ้นเดือน"}</TableHead>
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
