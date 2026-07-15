import Link from "next/link";
import { notFound } from "next/navigation";
import type { RowDataPacket } from "mysql2";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatThaiDate } from "@/lib/school-time";

type PageProps = {
  params: Promise<{ studentId: string }>;
};

type StudentRow = RowDataPacket & {
  fullname: string;
  student_code: string;
  classroom_name: string;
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

export default async function TeacherSdqStudentReportPage({ params }: PageProps) {
  const user = await requireRole(["admin", "teacher"]);
  const { studentId: studentIdParam } = await params;
  const studentId = Number(studentIdParam);

  if (!Number.isInteger(studentId)) {
    notFound();
  }

  const [studentRows] = await db.execute<StudentRow[]>(
    `SELECT CONCAT(COALESCE(s.prefix,''), s.firstname, ' ', s.lastname) fullname,
            s.student_code,
            c.name classroom_name
     FROM students s
     INNER JOIN student_enrollments se ON se.student_id = s.id
     INNER JOIN classrooms c ON c.id = se.classroom_id
     INNER JOIN academic_years ay ON ay.id = c.academic_year_id AND ay.is_active = TRUE
     WHERE s.id = :studentId
      AND s.deleted_at IS NULL
      AND se.status = 'กำลังศึกษา'
      AND (:isAdmin = TRUE OR EXISTS (
        SELECT 1
        FROM classroom_advisors ca
        WHERE ca.classroom_id = c.id
         AND ca.teacher_user_id = :userId
      ))
     LIMIT 1`,
    { isAdmin: user.role === "admin", studentId, userId: user.id },
  );
  const student = studentRows[0];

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
      AND EXISTS (
        SELECT 1
        FROM student_enrollments scope_se
        INNER JOIN classrooms scope_c ON scope_c.id=scope_se.classroom_id
        INNER JOIN academic_years scope_ay
          ON scope_ay.id=scope_c.academic_year_id AND scope_ay.is_active=TRUE
        WHERE scope_se.student_id=a.student_id
         AND scope_se.status='กำลังศึกษา'
         AND (:isAdmin=TRUE OR EXISTS (
           SELECT 1 FROM classroom_advisors scope_ca
           WHERE scope_ca.classroom_id=scope_c.id AND scope_ca.teacher_user_id=:userId
         ))
      )
     ORDER BY r.starts_on DESC,a.submitted_at DESC`,
    { isAdmin: user.role === "admin", studentId, userId: user.id },
  );

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand">ผล SDQ นักเรียนที่ปรึกษา</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-normal">{student.fullname}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {student.classroom_name} · รหัสนักเรียน {student.student_code}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/sdq/teacher">กลับหน้ารายชื่อ</Link>
        </Button>
      </section>

      <Card>
        <CardHeader><CardTitle>ประวัติผลการประเมิน</CardTitle></CardHeader>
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
                {assessments.length === 0 ? (
                  <TableRow>
                    <TableCell className="text-muted-foreground" colSpan={6}>
                      ยังไม่มีผลการประเมิน SDQ ของนักเรียนคนนี้
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
