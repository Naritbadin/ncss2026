import { notFound } from "next/navigation";
import type { RowDataPacket } from "mysql2";

import { submitTeacherSdqAction } from "@/actions/sdq";
import { SdqAssessmentForm } from "@/components/sdq-assessment-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";

type AssessPageProps = {
  params: Promise<{ studentId: string }>;
  searchParams?: Promise<{ error?: string }>;
};

type StudentRow = RowDataPacket & {
  id: number;
  student_code: string;
  fullname: string;
  classroom_name: string;
  teacher_assessment_id: number | null;
  round_id: number | null;
};

type QuestionRow = RowDataPacket & {
  question_no: number;
  prompt_th: string;
};

export default async function TeacherSdqAssessPage({ params, searchParams }: AssessPageProps) {
  const user = await requireRole(["admin", "teacher"]);
  const { studentId: studentIdParam } = await params;
  const search = await searchParams;
  const studentId = Number(studentIdParam);

  if (!Number.isInteger(studentId)) {
    notFound();
  }

  const [[studentRows], [questions]] = await Promise.all([
    db.execute<StudentRow[]>(
      `SELECT s.id,
              s.student_code,
              CONCAT(COALESCE(s.prefix,''), s.firstname, ' ', s.lastname) fullname,
              c.name classroom_name,
              r.id round_id,
              a.id teacher_assessment_id
       FROM students s
       INNER JOIN student_enrollments se ON se.student_id = s.id
       INNER JOIN classrooms c ON c.id = se.classroom_id
       INNER JOIN academic_years ay ON ay.id = c.academic_year_id AND ay.is_active = TRUE
       LEFT JOIN sdq_rounds r
        ON r.academic_year_id = ay.id
        AND r.status = 'open'
        AND r.starts_on <= ${BANGKOK_DATE_SQL}
        AND r.ends_on >= ${BANGKOK_DATE_SQL}
       LEFT JOIN sdq_assessments a
        ON a.student_id = s.id
        AND a.round_id = r.id
        AND a.evaluator_role = 'teacher'
        AND a.status = 'submitted'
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
    ),
    db.execute<QuestionRow[]>(
      `SELECT question_no, prompt_th
       FROM sdq_questions
       WHERE section = 'sdq' AND is_active = TRUE
       ORDER BY question_no`,
    ),
  ]);
  const student = studentRows[0];

  if (!student) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">ครูประเมินนักเรียน</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">{student.fullname}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{student.classroom_name} · รหัส {student.student_code}</p>
      </section>

      {search?.error === "answers" ? (
        <Notice title="คำตอบยังไม่ครบ" description="กรุณาตรวจสอบคำตอบ SDQ และแบบประเมินด้านหลังให้ครบก่อนส่งอีกครั้ง" />
      ) : null}
      {search?.error === "round" || !student.round_id ? (
        <Notice title="ยังไม่มีรอบประเมินที่เปิดอยู่" description="admin ต้องเปิดรอบประเมิน SDQ ก่อน ครูจึงจะบันทึกแบบประเมินได้" />
      ) : student.teacher_assessment_id ? (
        <Notice title="ประเมินนักเรียนคนนี้แล้ว" description="รอบปัจจุบันมีผลประเมินจากครูแล้ว หากต้องการประเมินใหม่ต้องให้ admin เปิดใหม่" />
      ) : (
        <Card>
          <CardContent className="pt-6">
            <SdqAssessmentForm action={submitTeacherSdqAction} evaluatorRole="teacher" questions={questions} studentId={student.id} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Notice({ description, title }: { description: string; title: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
}
