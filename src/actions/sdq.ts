"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

import { requireRole, requireStudent } from "@/lib/auth";
import { db } from "@/lib/db";
import { scoreSdqAssessment, type ImpactAnswers, type SdqAssessmentScore, type SdqEvaluatorRole } from "@/lib/sdq";

type RoundRow = RowDataPacket & {
  id: number;
};

type SqlExecutor = {
  execute: typeof db.execute;
};

function answerValue(formData: FormData, questionNo: number) {
  return Number(formData.get(`q${questionNo}`));
}

function readCoreAnswers(formData: FormData) {
  return Array.from({ length: 25 }, (_, index) => answerValue(formData, index + 1));
}

function readImpactAnswers(formData: FormData): ImpactAnswers {
  return {
    problem: Number(formData.get("impact_problem")),
    duration: Number(formData.get("impact_duration")),
    distress: Number(formData.get("impact_distress")),
    home: Number(formData.get("impact_home")),
    friends: Number(formData.get("impact_friends")),
    classroom: Number(formData.get("impact_classroom")),
    leisure: Number(formData.get("impact_leisure")),
    burden: Number(formData.get("impact_burden")),
  };
}

function scoreFormOrRedirect(formData: FormData, redirectPath: string): SdqAssessmentScore {
  try {
    return scoreSdqAssessment({
      answers: readCoreAnswers(formData),
      impactAnswers: readImpactAnswers(formData),
    });
  } catch {
    redirect(`${redirectPath}?error=answers`);
  }
}

async function getOpenRound(connection: SqlExecutor = db) {
  const [rows] = await connection.execute<RoundRow[]>(
    `SELECT id
     FROM sdq_rounds
     WHERE status = 'open'
      AND starts_on <= CURRENT_DATE()
      AND ends_on >= CURRENT_DATE()
     ORDER BY starts_on DESC, id DESC
     LIMIT 1`,
  );

  return rows[0] ?? null;
}

export async function submitStudentSdqAction(formData: FormData) {
  const student = await requireStudent();
  const evaluatorRole = String(formData.get("evaluatorRole")) as SdqEvaluatorRole;

  if (evaluatorRole !== "student" && evaluatorRole !== "parent") {
    redirect("/student/sdq?error=role");
  }

  const evaluatorName = evaluatorRole === "parent"
    ? String(formData.get("evaluatorName") ?? "").trim()
    : `${student.prefix ?? ""}${student.firstname} ${student.lastname}`.trim();
  const evaluatorRelation = evaluatorRole === "parent"
    ? String(formData.get("evaluatorRelation") ?? "").trim()
    : null;

  if (evaluatorRole === "parent" && (!evaluatorName || !evaluatorRelation)) {
    redirect("/student/sdq/parent?error=parent");
  }

  const score = scoreFormOrRedirect(
    formData,
    evaluatorRole === "parent" ? "/student/sdq/parent" : "/student/sdq/self",
  );
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const round = await getOpenRound(connection);

    if (!round) {
      redirect(evaluatorRole === "parent" ? "/student/sdq/parent?error=round" : "/student/sdq/self?error=round");
    }

    const [existingRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id
       FROM sdq_assessments
       WHERE round_id = :roundId
        AND student_id = :studentId
        AND evaluator_role = :evaluatorRole
        AND status = 'submitted'
       LIMIT 1`,
      {
        evaluatorRole,
        roundId: round.id,
        studentId: student.studentId,
      },
    );

    if (existingRows[0]) {
      redirect(evaluatorRole === "parent" ? "/student/sdq/parent?error=duplicate" : "/student/sdq/self?error=duplicate");
    }

    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO sdq_assessments
        (
          round_id, student_id, evaluator_role, evaluator_name, evaluator_relation, status,
          emotional_score, conduct_score, hyperactivity_score, peer_score, prosocial_score,
          total_difficulties_score, impact_score,
          emotional_result, conduct_result, hyperactivity_result, peer_result, prosocial_result,
          total_difficulties_result, impact_result, submitted_at
        )
       VALUES
        (
          :roundId, :studentId, :evaluatorRole, :evaluatorName, :evaluatorRelation, 'submitted',
          :emotionalScore, :conductScore, :hyperactivityScore, :peerScore, :prosocialScore,
          :totalDifficultiesScore, :impactScore,
          :emotionalResult, :conductResult, :hyperactivityResult, :peerResult, :prosocialResult,
          :totalDifficultiesResult, :impactResult, NOW()
        )`,
      {
        conductResult: score.interpretations.conduct,
        conductScore: score.scores.conduct,
        emotionalResult: score.interpretations.emotional,
        emotionalScore: score.scores.emotional,
        evaluatorName,
        evaluatorRelation,
        evaluatorRole,
        hyperactivityResult: score.interpretations.hyperactivity,
        hyperactivityScore: score.scores.hyperactivity,
        impactResult: score.impact.result,
        impactScore: score.impact.score,
        peerResult: score.interpretations.peerProblems,
        peerScore: score.scores.peerProblems,
        prosocialResult: score.interpretations.prosocial,
        prosocialScore: score.scores.prosocial,
        roundId: round.id,
        studentId: student.studentId,
        totalDifficultiesResult: score.interpretations.total,
        totalDifficultiesScore: score.scores.totalDifficulties,
      },
    );
    const assessmentId = result.insertId;
    const answerRows = [
      ...score.answers.map((answer, index) => [assessmentId, index + 1, answer]),
      [assessmentId, 26, score.impact.answers.problem],
      [assessmentId, 27, score.impact.answers.duration],
      [assessmentId, 28, score.impact.answers.distress],
      [assessmentId, 29, score.impact.answers.home],
      [assessmentId, 30, score.impact.answers.friends],
      [assessmentId, 31, score.impact.answers.classroom],
      [assessmentId, 32, score.impact.answers.leisure],
      [assessmentId, 33, score.impact.answers.burden],
    ];

    await connection.query(
      `INSERT INTO sdq_answers (assessment_id, question_no, answer_value)
       VALUES ?`,
      [answerRows],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/student/sdq");
  revalidatePath("/student/sdq/results");
  redirect("/student/sdq/results?success=submitted");
}

export async function submitTeacherSdqAction(formData: FormData) {
  const user = await requireRole(["admin", "teacher"]);
  const studentId = Number(formData.get("studentId"));

  if (!Number.isInteger(studentId) || studentId <= 0) {
    redirect("/sdq/teacher?error=student");
  }

  const score = scoreFormOrRedirect(formData, `/sdq/teacher/assess/${studentId}`);
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const round = await getOpenRound(connection);

    if (!round) {
      redirect(`/sdq/teacher/assess/${studentId}?error=round`);
    }

    if (user.role !== "admin") {
      const [scopeRows] = await connection.execute<RowDataPacket[]>(
        `SELECT s.id
         FROM students s
         INNER JOIN student_enrollments se ON se.student_id = s.id
         INNER JOIN classroom_advisors ca ON ca.classroom_id = se.classroom_id
         INNER JOIN classrooms c ON c.id = se.classroom_id
         INNER JOIN academic_years ay ON ay.id = c.academic_year_id AND ay.is_active = TRUE
         WHERE s.id = :studentId
          AND ca.teacher_user_id = :teacherId
          AND s.deleted_at IS NULL
         LIMIT 1`,
        { studentId, teacherId: user.id },
      );

      if (!scopeRows[0]) {
        redirect("/sdq/teacher?error=scope");
      }
    }

    const [existingRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id
       FROM sdq_assessments
       WHERE round_id = :roundId
        AND student_id = :studentId
        AND evaluator_role = 'teacher'
        AND status = 'submitted'
       LIMIT 1`,
      { roundId: round.id, studentId },
    );

    if (existingRows[0]) {
      redirect(`/sdq/teacher/assess/${studentId}?error=duplicate`);
    }

    const evaluatorName = `${user.prefix ?? ""}${user.firstname} ${user.lastname}`.trim();
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO sdq_assessments
        (
          round_id, student_id, evaluator_role, evaluator_user_id, evaluator_name, status,
          emotional_score, conduct_score, hyperactivity_score, peer_score, prosocial_score,
          total_difficulties_score, impact_score,
          emotional_result, conduct_result, hyperactivity_result, peer_result, prosocial_result,
          total_difficulties_result, impact_result, submitted_at
        )
       VALUES
        (
          :roundId, :studentId, 'teacher', :teacherId, :evaluatorName, 'submitted',
          :emotionalScore, :conductScore, :hyperactivityScore, :peerScore, :prosocialScore,
          :totalDifficultiesScore, :impactScore,
          :emotionalResult, :conductResult, :hyperactivityResult, :peerResult, :prosocialResult,
          :totalDifficultiesResult, :impactResult, NOW()
        )`,
      {
        conductResult: score.interpretations.conduct,
        conductScore: score.scores.conduct,
        emotionalResult: score.interpretations.emotional,
        emotionalScore: score.scores.emotional,
        evaluatorName,
        hyperactivityResult: score.interpretations.hyperactivity,
        hyperactivityScore: score.scores.hyperactivity,
        impactResult: score.impact.result,
        impactScore: score.impact.score,
        peerResult: score.interpretations.peerProblems,
        peerScore: score.scores.peerProblems,
        prosocialResult: score.interpretations.prosocial,
        prosocialScore: score.scores.prosocial,
        roundId: round.id,
        studentId,
        teacherId: user.id,
        totalDifficultiesResult: score.interpretations.total,
        totalDifficultiesScore: score.scores.totalDifficulties,
      },
    );
    const assessmentId = result.insertId;
    const answerRows = [
      ...score.answers.map((answer, index) => [assessmentId, index + 1, answer]),
      [assessmentId, 26, score.impact.answers.problem],
      [assessmentId, 27, score.impact.answers.duration],
      [assessmentId, 28, score.impact.answers.distress],
      [assessmentId, 29, score.impact.answers.home],
      [assessmentId, 30, score.impact.answers.friends],
      [assessmentId, 31, score.impact.answers.classroom],
      [assessmentId, 32, score.impact.answers.leisure],
      [assessmentId, 33, score.impact.answers.burden],
    ];

    await connection.query(
      `INSERT INTO sdq_answers (assessment_id, question_no, answer_value)
       VALUES ?`,
      [answerRows],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/sdq/teacher");
  revalidatePath("/sdq/teacher/status");
  redirect("/sdq/teacher?success=submitted");
}

export async function createSdqRoundAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const academicYearId = Number(formData.get("academicYearId"));
  const termIdValue = String(formData.get("termId") ?? "");
  const termId = termIdValue ? Number(termIdValue) : null;
  const name = String(formData.get("name") ?? "").trim();
  const startsOn = String(formData.get("startsOn") ?? "").trim();
  const endsOn = String(formData.get("endsOn") ?? "").trim();
  const status = String(formData.get("status") ?? "draft");

  if (!Number.isInteger(academicYearId) || !name || !startsOn || !endsOn || !["draft", "open"].includes(status)) {
    redirect("/admin/sdq/rounds?error=invalid");
  }

  if (endsOn < startsOn) {
    redirect("/admin/sdq/rounds?error=dates");
  }

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    if (status === "open") {
      const [overlapRows] = await connection.execute<RowDataPacket[]>(
        `SELECT id
         FROM sdq_rounds
         WHERE status = 'open'
          AND starts_on <= :endsOn
          AND ends_on >= :startsOn
         LIMIT 1`,
        { endsOn, startsOn },
      );

      if (overlapRows[0]) {
        redirect("/admin/sdq/rounds?error=overlap");
      }
    }

    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO sdq_rounds(academic_year_id, term_id, name, starts_on, ends_on, status, created_by_user_id)
       VALUES(:academicYearId, :termId, :name, :startsOn, :endsOn, :status, :adminId)`,
      { academicYearId, adminId: admin.id, endsOn, name, startsOn, status, termId },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id, action, entity_table, entity_id, new_values)
       VALUES(:adminId, 'create_sdq_round', 'sdq_rounds', :roundId, JSON_OBJECT('name', :name, 'status', :status))`,
      { adminId: admin.id, name, roundId: result.insertId, status },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/admin/sdq");
  revalidatePath("/admin/sdq/rounds");
  redirect("/admin/sdq/rounds?success=created");
}

export async function updateSdqRoundStatusAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const roundId = Number(formData.get("roundId"));
  const status = String(formData.get("status") ?? "");

  if (!Number.isInteger(roundId) || !["draft", "open", "closed", "archived"].includes(status)) {
    redirect("/admin/sdq/rounds?error=invalid");
  }

  if (status === "open") {
    const [overlapRows] = await db.execute<RowDataPacket[]>(
      `SELECT existing.id
       FROM sdq_rounds target
       INNER JOIN sdq_rounds existing
        ON existing.status = 'open'
        AND existing.id <> target.id
        AND existing.starts_on <= target.ends_on
        AND existing.ends_on >= target.starts_on
       WHERE target.id = :roundId
       LIMIT 1`,
      { roundId },
    );

    if (overlapRows[0]) {
      redirect("/admin/sdq/rounds?error=overlap");
    }
  }

  await db.execute(
    `UPDATE sdq_rounds SET status = :status WHERE id = :roundId`,
    { roundId, status },
  );
  await db.execute(
    `INSERT INTO audit_logs(actor_user_id, action, entity_table, entity_id, new_values)
     VALUES(:adminId, 'update_sdq_round_status', 'sdq_rounds', :roundId, JSON_OBJECT('status', :status))`,
    { adminId: admin.id, roundId, status },
  );

  revalidatePath("/admin/sdq");
  revalidatePath("/admin/sdq/rounds");
  redirect("/admin/sdq/rounds?success=updated");
}

export async function voidSdqAssessmentAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const assessmentId = Number(formData.get("assessmentId"));
  const reason = String(formData.get("reason") ?? "").trim();

  if (!Number.isInteger(assessmentId) || !reason) {
    redirect("/admin/sdq?error=invalid");
  }

  const [result] = await db.execute<ResultSetHeader>(
    `UPDATE sdq_assessments
     SET status = 'voided',
         voided_at = NOW(),
         voided_by_user_id = :adminId,
         void_reason = :reason
     WHERE id = :assessmentId
       AND status = 'submitted'`,
    { adminId: admin.id, assessmentId, reason },
  );

  if (result.affectedRows !== 1) {
    redirect("/admin/sdq?error=not-found");
  }

  await db.execute(
    `INSERT INTO audit_logs(actor_user_id, action, entity_table, entity_id, reason)
     VALUES(:adminId, 'void_sdq_assessment', 'sdq_assessments', :assessmentId, :reason)`,
    { adminId: admin.id, assessmentId, reason },
  );

  revalidatePath("/admin/sdq");
  redirect("/admin/sdq?success=voided");
}
