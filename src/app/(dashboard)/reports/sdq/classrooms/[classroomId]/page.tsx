import Link from "next/link";
import { notFound } from "next/navigation";
import type { RowDataPacket } from "mysql2";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";

type PageProps = {
  params: Promise<{ classroomId: string }>;
  searchParams?: Promise<{ page?: string }>;
};

type StudentRow = RowDataPacket & {
  student_id: number;
  student_code: string;
  fullname: string;
  student_result: string | null;
  parent_result: string | null;
  teacher_result: string | null;
};

type CountRow = RowDataPacket & { total: number };

const PAGE_SIZE = 25;

export default async function SdqClassroomReportPage({ params, searchParams }: PageProps) {
  await requireRole(["admin", "executive"]);
  const { classroomId: classroomIdParam } = await params;
  const query = await searchParams;
  const classroomId = Number(classroomIdParam);
  const requestedPage = pageParam(query?.page);

  if (!Number.isInteger(classroomId)) {
    notFound();
  }

  const [countRows] = await db.execute<CountRow[]>(
    `SELECT COUNT(*) total
     FROM student_enrollments se
     INNER JOIN students s ON s.id = se.student_id
     WHERE se.classroom_id = :classroomId
      AND s.deleted_at IS NULL`,
    { classroomId },
  );
  const total = Number(countRows[0]?.total ?? 0);
  const page = clampPage(requestedPage, total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const [rows] = await db.execute<StudentRow[]>(
    `SELECT s.id student_id,
            s.student_code,
            CONCAT(COALESCE(s.prefix,''), s.firstname, ' ', s.lastname) fullname,
            MAX(CASE WHEN a.evaluator_role = 'student' THEN a.total_difficulties_result END) student_result,
            MAX(CASE WHEN a.evaluator_role = 'parent' THEN a.total_difficulties_result END) parent_result,
            MAX(CASE WHEN a.evaluator_role = 'teacher' THEN a.total_difficulties_result END) teacher_result
     FROM students s
     INNER JOIN student_enrollments se ON se.student_id = s.id AND se.classroom_id = :classroomId
     LEFT JOIN sdq_rounds r
      ON r.status = 'open'
      AND r.starts_on <= ${BANGKOK_DATE_SQL}
      AND r.ends_on >= ${BANGKOK_DATE_SQL}
     LEFT JOIN sdq_assessments a
      ON a.student_id = s.id
      AND a.round_id = r.id
      AND a.status = 'submitted'
     WHERE s.deleted_at IS NULL
     GROUP BY s.id, s.student_code, s.prefix, s.firstname, s.lastname, se.student_number
     ORDER BY se.student_number, s.firstname
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    { classroomId },
  );

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">รายงาน SDQ</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">รายห้อง</h1>
      </section>

      <Card>
        <CardHeader><CardTitle>นักเรียนในห้อง</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>รหัส</TableHead>
                  <TableHead>ชื่อ-สกุล</TableHead>
                  <TableHead>นักเรียน</TableHead>
                  <TableHead>ผู้ปกครอง</TableHead>
                  <TableHead>ครู</TableHead>
                  <TableHead>รายบุคคล</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.student_id}>
                    <TableCell>{row.student_code}</TableCell>
                    <TableCell>{row.fullname}</TableCell>
                    <TableCell><StatusBadge status={row.student_result ?? "ยังไม่ส่ง"} /></TableCell>
                    <TableCell><StatusBadge status={row.parent_result ?? "ยังไม่ส่ง"} /></TableCell>
                    <TableCell><StatusBadge status={row.teacher_result ?? "ยังไม่ส่ง"} /></TableCell>
                    <TableCell>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/reports/sdq/students/${row.student_id}`}>เปิด</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <PaginationControls
            currentPage={page}
            pageSize={PAGE_SIZE}
            params={query}
            pathname={`/reports/sdq/classrooms/${classroomId}`}
            total={total}
          />
        </CardContent>
      </Card>
    </div>
  );
}
