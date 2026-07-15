import { notFound } from "next/navigation";
import type { RowDataPacket } from "mysql2";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { formatThaiDate } from "@/lib/school-time";

type PageProps = {
  params: Promise<{ studentId: string }>;
  searchParams?: Promise<{ page?: string }>;
};

type StudentRow = RowDataPacket & {
  fullname: string;
  student_code: string;
};

type AssessmentRow = RowDataPacket & {
  id: number;
  round_name: string;
  evaluator_role: "student" | "parent" | "teacher";
  submitted_date: string;
  emotional_result: string | null;
  conduct_result: string | null;
  hyperactivity_result: string | null;
  peer_result: string | null;
  prosocial_result: string | null;
  total_difficulties_score: number | null;
  total_difficulties_result: string | null;
  impact_result: string | null;
};

const roleLabels = {
  parent: "ผู้ปกครอง",
  student: "นักเรียน",
  teacher: "ครู",
};

const PAGE_SIZE = 25;

export default async function SdqStudentReportPage({ params, searchParams }: PageProps) {
  await requireRole(["admin", "executive"]);
  const { studentId: studentIdParam } = await params;
  const query = await searchParams;
  const studentId = Number(studentIdParam);
  const requestedPage = pageParam(query?.page);

  if (!Number.isInteger(studentId)) {
    notFound();
  }

  const [[studentRows], [countRows]] = await Promise.all([
    db.execute<StudentRow[]>(
      `SELECT CONCAT(COALESCE(prefix,''), firstname, ' ', lastname) fullname, student_code
       FROM students
       WHERE id = :studentId AND deleted_at IS NULL
       LIMIT 1`,
      { studentId },
    ),
    db.execute<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) total
       FROM sdq_assessments
       WHERE student_id = :studentId
        AND status = 'submitted'`,
      { studentId },
    ),
  ]);
  const student = studentRows[0];
  const total = Number(countRows[0]?.total ?? 0);
  const page = clampPage(requestedPage, total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);

  if (!student) {
    notFound();
  }

  const [assessments] = await db.execute<AssessmentRow[]>(
    `SELECT a.id,
            r.name round_name,
            a.evaluator_role,
            DATE_FORMAT(a.submitted_at, '%Y-%m-%d') submitted_date,
            a.emotional_result,
            a.conduct_result,
            a.hyperactivity_result,
            a.peer_result,
            a.prosocial_result,
            a.total_difficulties_score,
            a.total_difficulties_result,
            a.impact_result
     FROM sdq_assessments a
     INNER JOIN sdq_rounds r ON r.id = a.round_id
     WHERE a.student_id = :studentId
      AND a.status = 'submitted'
     ORDER BY r.starts_on DESC, a.submitted_at DESC
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    { studentId },
  );

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">รายงาน SDQ รายบุคคล</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">{student.fullname}</h1>
        <p className="mt-1 text-sm text-muted-foreground">รหัสนักเรียน {student.student_code}</p>
      </section>

      <Card>
        <CardHeader><CardTitle>ประวัติผลประเมิน</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>รอบ</TableHead>
                  <TableHead>ผู้ประเมิน</TableHead>
                  <TableHead>วันที่ส่ง</TableHead>
                  <TableHead>รวมปัญหา</TableHead>
                  <TableHead>ผลกระทบ</TableHead>
                  <TableHead>ด้านย่อย</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assessments.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.round_name}</TableCell>
                    <TableCell>{roleLabels[row.evaluator_role]}</TableCell>
                    <TableCell>{formatThaiDate(row.submitted_date)}</TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <StatusBadge status={row.total_difficulties_result ?? "-"} />
                        <p className="text-xs text-muted-foreground">คะแนน {row.total_difficulties_score ?? "-"}</p>
                      </div>
                    </TableCell>
                    <TableCell><StatusBadge status={row.impact_result ?? "-"} /></TableCell>
                    <TableCell className="min-w-72 text-sm">
                      อารมณ์: {row.emotional_result ?? "-"} · ความประพฤติ: {row.conduct_result ?? "-"} · สมาธิ: {row.hyperactivity_result ?? "-"} · เพื่อน: {row.peer_result ?? "-"} · สังคม: {row.prosocial_result ?? "-"}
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
            pathname={`/reports/sdq/students/${studentId}`}
            total={total}
          />
        </CardContent>
      </Card>
    </div>
  );
}
