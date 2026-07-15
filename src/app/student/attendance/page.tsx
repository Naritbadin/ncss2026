import type { RowDataPacket } from "mysql2";
import { CalendarCheck } from "lucide-react";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { formatThaiDate } from "@/lib/school-time";

type AttendanceRow = RowDataPacket & {
  attendance_date: string;
  status: string;
  note: string | null;
  classroom_name: string | null;
};

type StudentAttendancePageProps = {
  searchParams?: Promise<{ page?: string }>;
};

const PAGE_SIZE = 25;

export default async function StudentAttendancePage({ searchParams }: StudentAttendancePageProps) {
  const student = await requireStudentReady();
  const params = await searchParams;
  const requestedPage = pageParam(params?.page);
  const [countRows] = await db.execute<(RowDataPacket & { total: number })[]>(
    `SELECT COUNT(*) total
     FROM student_attendance_records
     WHERE student_id = :studentId`,
    { studentId: student.studentId },
  );
  const total = Number(countRows[0]?.total ?? 0);
  const page = clampPage(requestedPage, total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const [rows] = await db.execute<AttendanceRow[]>(
    `SELECT DATE_FORMAT(sas.attendance_date, '%Y-%m-%d') attendance_date,
            sar.status,
            sar.note,
            c.name classroom_name
     FROM student_attendance_records sar
     INNER JOIN student_attendance_sessions sas ON sas.id = sar.session_id
     LEFT JOIN classrooms c ON c.id = sas.classroom_id
     WHERE sar.student_id = :studentId
     ORDER BY sas.attendance_date DESC
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    { studentId: student.studentId },
  );

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">การมาเรียน</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">ประวัติการมาเรียนของฉัน</h1>
        <p className="mt-1 text-sm text-muted-foreground">แสดงข้อมูลล่าสุดสูงสุด 120 รายการจากรอบเช็คชื่อของห้องเรียน</p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarCheck className="h-5 w-5" aria-hidden="true" />
            รายการล่าสุด
          </CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length ? (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>วันที่</TableHead>
                      <TableHead>ห้อง</TableHead>
                      <TableHead>สถานะ</TableHead>
                      <TableHead>หมายเหตุ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={`${row.attendance_date}-${row.classroom_name ?? ""}`}>
                        <TableCell>{formatThaiDate(row.attendance_date)}</TableCell>
                        <TableCell>{row.classroom_name ?? "-"}</TableCell>
                        <TableCell><StatusBadge status={row.status} /></TableCell>
                        <TableCell>{row.note ?? "-"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            <PaginationControls
              currentPage={page}
              pageSize={PAGE_SIZE}
              params={params}
              pathname="/student/attendance"
              total={total}
            />
            </>
          ) : (
            <EmptyState title="ยังไม่มีประวัติการมาเรียน" description="เมื่อครูที่ปรึกษาบันทึกการมาเรียน ระบบจะแสดงรายการของคุณที่นี่" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
