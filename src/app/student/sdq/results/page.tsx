import type { RowDataPacket } from "mysql2";
import { BarChart3 } from "lucide-react";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { formatThaiDate } from "@/lib/school-time";

type AssessmentRow = RowDataPacket & {
  id: number;
  round_name: string;
  evaluator_role: "student" | "parent" | "teacher";
  evaluator_name: string | null;
  submitted_date: string;
  emotional_result: string | null;
  conduct_result: string | null;
  hyperactivity_result: string | null;
  peer_result: string | null;
  prosocial_result: string | null;
  total_difficulties_result: string | null;
  impact_result: string | null;
  total_difficulties_score: number | null;
};

const roleLabels = {
  parent: "ผู้ปกครอง",
  student: "นักเรียน",
  teacher: "ครู",
};

type StudentSdqResultsPageProps = {
  searchParams?: Promise<{ page?: string }>;
};

const PAGE_SIZE = 25;

export default async function StudentSdqResultsPage({ searchParams }: StudentSdqResultsPageProps) {
  const student = await requireStudentReady();
  const params = await searchParams;
  const requestedPage = pageParam(params?.page);
  const [countRows] = await db.execute<(RowDataPacket & { total: number })[]>(
    `SELECT COUNT(*) total
     FROM sdq_assessments
     WHERE student_id = :studentId
      AND status = 'submitted'`,
    { studentId: student.studentId },
  );
  const total = Number(countRows[0]?.total ?? 0);
  const page = clampPage(requestedPage, total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const [rows] = await db.execute<AssessmentRow[]>(
    `SELECT a.id,
            r.name round_name,
            a.evaluator_role,
            a.evaluator_name,
            DATE_FORMAT(a.submitted_at, '%Y-%m-%d') submitted_date,
            a.emotional_result,
            a.conduct_result,
            a.hyperactivity_result,
            a.peer_result,
            a.prosocial_result,
            a.total_difficulties_result,
            a.impact_result,
            a.total_difficulties_score
     FROM sdq_assessments a
     INNER JOIN sdq_rounds r ON r.id = a.round_id
     WHERE a.student_id = :studentId
      AND a.status = 'submitted'
     ORDER BY r.starts_on DESC, a.submitted_at DESC
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    { studentId: student.studentId },
  );

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">ผลการประเมิน SDQ</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">ประวัติผลการประเมินของฉัน</h1>
        <p className="mt-1 text-sm text-muted-foreground">จะแสดงผลแปลคะแนนของนักเรียน ผู้ปกครอง และครู เมื่อมีการส่งแบบประเมินในแต่ละรอบ</p>
      </section>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
            ผลประเมินย้อนหลัง
          </CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length ? (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>รอบ</TableHead>
                      <TableHead>ผู้ประเมิน</TableHead>
                      <TableHead>วันที่ส่ง</TableHead>
                      <TableHead>รวมปัญหา</TableHead>
                      <TableHead>ผลกระทบ</TableHead>
                      <TableHead>รายละเอียดด้าน</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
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
              params={params}
              pathname="/student/sdq/results"
              total={total}
            />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">ยังไม่มีข้อมูลผลประเมินในระบบ</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
