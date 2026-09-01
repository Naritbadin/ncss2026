import Link from "next/link";
import { notFound } from "next/navigation";
import type { RowDataPacket } from "mysql2";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { SdqResultList } from "@/components/sdq-result-list";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";

type PageProps = {
  params: Promise<{ studentId: string }>;
  searchParams?: Promise<{ page?: string }>;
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

const PAGE_SIZE = 25;

export default async function TeacherSdqStudentReportPage({ params, searchParams }: PageProps) {
  const user = await requireRole(["admin", "teacher", "trainee"]);
  const { studentId: studentIdParam } = await params;
  const query = await searchParams;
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

  const [countRows] = await db.execute<(RowDataPacket & { total: number })[]>(
    `SELECT COUNT(*) total
     FROM sdq_assessments
     WHERE student_id=:studentId AND status='submitted'`,
    { studentId },
  );
  const total = Number(countRows[0]?.total ?? 0);
  const page = clampPage(pageParam(query?.page), total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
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
     ORDER BY r.starts_on DESC,a.submitted_at DESC
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    { isAdmin: user.role === "admin", studentId, userId: user.id },
  );

  return (
    <div className="space-y-6">
      <PageHeader
        actions={<Button asChild variant="outline"><Link href="/sdq/teacher">กลับหน้ารายชื่อ</Link></Button>}
        description={`${student.classroom_name} · รหัสนักเรียน ${student.student_code}`}
        eyebrow="ผล SDQ นักเรียนที่ปรึกษา"
        title={student.fullname}
      />

      <section className="space-y-4" aria-labelledby="student-sdq-history-title">
        <header>
          <h2 className="font-semibold" id="student-sdq-history-title">ประวัติผลการประเมิน</h2>
          <p className="mt-1 text-sm text-muted-foreground">ผลจากนักเรียน ผู้ปกครอง และครู เรียงจากรอบล่าสุด</p>
        </header>
        <SdqResultList items={assessments} />
        <PaginationControls
          currentPage={page}
          pageSize={PAGE_SIZE}
          params={query}
          pathname={`/sdq/teacher/students/${studentId}`}
          total={total}
        />
      </section>
    </div>
  );
}
