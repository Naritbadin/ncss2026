import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { BarChart3 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type SummaryRow = RowDataPacket & {
  total_students: number;
  submitted_assessments: number;
  risk_count: number;
  problem_count: number;
};

type ClassroomRow = RowDataPacket & {
  classroom_id: number;
  classroom_name: string;
  total_students: number;
  student_done: number;
  parent_done: number;
  teacher_done: number;
  risk_count: number;
  problem_count: number;
};

export default async function SdqReportPage() {
  await requireRole(["admin", "executive"]);
  const [[summaryRows], [classrooms]] = await Promise.all([
    db.execute<SummaryRow[]>(
      `SELECT
        (SELECT COUNT(*)
         FROM students s
         INNER JOIN student_enrollments se ON se.student_id = s.id
         INNER JOIN academic_years ay ON ay.id = se.academic_year_id AND ay.is_active = TRUE
         WHERE s.deleted_at IS NULL) total_students,
        COUNT(a.id) submitted_assessments,
        SUM(CASE WHEN a.total_difficulties_result = 'เสี่ยง' OR a.impact_result = 'เสี่ยง' THEN 1 ELSE 0 END) risk_count,
        SUM(CASE WHEN a.total_difficulties_result = 'มีปัญหา' OR a.impact_result = 'มีปัญหา' THEN 1 ELSE 0 END) problem_count
       FROM sdq_rounds r
       LEFT JOIN sdq_assessments a ON a.round_id = r.id AND a.status = 'submitted'
       WHERE r.status = 'open'
        AND r.starts_on <= CURRENT_DATE()
        AND r.ends_on >= CURRENT_DATE()`,
    ),
    db.execute<ClassroomRow[]>(
      `SELECT c.id classroom_id,
              c.name classroom_name,
              COUNT(DISTINCT s.id) total_students,
              COUNT(DISTINCT CASE WHEN a.evaluator_role = 'student' THEN s.id END) student_done,
              COUNT(DISTINCT CASE WHEN a.evaluator_role = 'parent' THEN s.id END) parent_done,
              COUNT(DISTINCT CASE WHEN a.evaluator_role = 'teacher' THEN s.id END) teacher_done,
              SUM(CASE WHEN a.total_difficulties_result = 'เสี่ยง' OR a.impact_result = 'เสี่ยง' THEN 1 ELSE 0 END) risk_count,
              SUM(CASE WHEN a.total_difficulties_result = 'มีปัญหา' OR a.impact_result = 'มีปัญหา' THEN 1 ELSE 0 END) problem_count
       FROM classrooms c
       INNER JOIN academic_years ay ON ay.id = c.academic_year_id AND ay.is_active = TRUE
       LEFT JOIN student_enrollments se ON se.classroom_id = c.id
       LEFT JOIN students s ON s.id = se.student_id AND s.deleted_at IS NULL
       LEFT JOIN sdq_rounds r
        ON r.status = 'open'
        AND r.starts_on <= CURRENT_DATE()
        AND r.ends_on >= CURRENT_DATE()
       LEFT JOIN sdq_assessments a
        ON a.student_id = s.id
        AND a.round_id = r.id
        AND a.status = 'submitted'
       GROUP BY c.id, c.name, c.class_level, c.room
       ORDER BY c.class_level, c.room`,
    ),
  ]);
  const summary = summaryRows[0];

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">รายงาน SDQ</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">ภาพรวมทั้งโรงเรียน</h1>
        <p className="mt-1 text-sm text-muted-foreground">ดูภาพรวมก่อน แล้วเจาะลงรายห้องและรายบุคคล</p>
      </section>

      <div className="grid gap-4 md:grid-cols-4">
        <Metric label="นักเรียนทั้งหมด" value={Number(summary?.total_students ?? 0)} />
        <Metric label="ผลประเมินที่ส่งแล้ว" value={Number(summary?.submitted_assessments ?? 0)} />
        <Metric label="กลุ่มเสี่ยง" value={Number(summary?.risk_count ?? 0)} />
        <Metric label="มีปัญหา" value={Number(summary?.problem_count ?? 0)} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
            สรุปรายห้อง
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ห้อง</TableHead>
                  <TableHead>นักเรียน</TableHead>
                  <TableHead>นักเรียนส่ง</TableHead>
                  <TableHead>ผู้ปกครองส่ง</TableHead>
                  <TableHead>ครูส่ง</TableHead>
                  <TableHead>เสี่ยง/มีปัญหา</TableHead>
                  <TableHead>รายละเอียด</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {classrooms.map((row) => (
                  <TableRow key={row.classroom_id}>
                    <TableCell>{row.classroom_name}</TableCell>
                    <TableCell>{row.total_students}</TableCell>
                    <TableCell>{row.student_done}</TableCell>
                    <TableCell>{row.parent_done}</TableCell>
                    <TableCell>{row.teacher_done}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <StatusBadge status={`เสี่ยง ${row.risk_count ?? 0}`} />
                        <StatusBadge status={`มีปัญหา ${row.problem_count ?? 0}`} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/reports/sdq/classrooms/${row.classroom_id}`}>เปิดรายห้อง</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}
