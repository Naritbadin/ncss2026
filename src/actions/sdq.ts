"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

import { requireRole, requireStudent } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  optionalDate,
  optionalPositiveInteger,
  requiredPositiveInteger,
  requiredText,
} from "@/lib/form-validation";
import { strictFormNumber } from "@/lib/form-values";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";
import { scoreSdqAssessment, type ImpactAnswers, type SdqAssessmentScore, type SdqEvaluatorRole } from "@/lib/sdq";
import { isSdqRoundConfigurationValid } from "@/lib/sdq-round";

type RoundRow = RowDataPacket & {
  academic_year_id: number;
  id: number;
};

type SqlExecutor = {
  execute: typeof db.execute;
};
type DbConnection = Awaited<ReturnType<typeof db.getConnection>>;

function validatedOrRedirect<T>(read: () => T, path: string): T {
  try {
    return read();
  } catch {
    redirect(path);
  }
}

const SDQ_ROUND_MUTATION_LOCK = "ncss2026:sdq-round-mutation";

async function acquireSdqRoundMutationLock(connection: DbConnection) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT GET_LOCK(:lockName,5) acquired`,
    { lockName: SDQ_ROUND_MUTATION_LOCK },
  );
  return Number(rows[0]?.acquired) === 1;
}

async function releaseSdqRoundMutationLock(connection: DbConnection) {
  await connection.execute(`SELECT RELEASE_LOCK(:lockName)`, {
    lockName: SDQ_ROUND_MUTATION_LOCK,
  });
}

function answerValue(formData: FormData, questionNo: number) {
  return strictFormNumber(formData, `q${questionNo}`);
}

function readCoreAnswers(formData: FormData) {
  return Array.from({ length: 25 }, (_, index) => answerValue(formData, index + 1));
}

function readImpactAnswers(formData: FormData): ImpactAnswers {
  return {
    problem: strictFormNumber(formData, "impact_problem"),
    duration: strictFormNumber(formData, "impact_duration"),
    distress: strictFormNumber(formData, "impact_distress"),
    home: strictFormNumber(formData, "impact_home"),
    friends: strictFormNumber(formData, "impact_friends"),
    classroom: strictFormNumber(formData, "impact_classroom"),
    leisure: strictFormNumber(formData, "impact_leisure"),
    burden: strictFormNumber(formData, "impact_burden"),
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
    `SELECT id,academic_year_id
     FROM sdq_rounds
     WHERE status = 'open'
      AND starts_on <= ${BANGKOK_DATE_SQL}
      AND ends_on >= ${BANGKOK_DATE_SQL}
     ORDER BY starts_on DESC, id DESC
     LIMIT 1 FOR UPDATE`,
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
    ? validatedOrRedirect(
        () => requiredText(formData.get("evaluatorName"), "EVALUATOR_NAME", 150),
        "/student/sdq/parent?error=parent",
      )
    : requiredText(`${student.prefix ?? ""}${student.firstname} ${student.lastname}`, "EVALUATOR_NAME", 150);
  const evaluatorRelation = evaluatorRole === "parent"
    ? validatedOrRedirect(
        () => requiredText(formData.get("evaluatorRelation"), "EVALUATOR_RELATION", 80),
        "/student/sdq/parent?error=parent",
      )
    : null;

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

    const [enrollmentRows] = await connection.execute<RowDataPacket[]>(
      `SELECT s.id
       FROM students s
       INNER JOIN student_enrollments se
        ON se.student_id=s.id AND se.academic_year_id=:academicYearId
       WHERE s.id=:studentId
        AND s.deleted_at IS NULL
        AND se.status='กำลังศึกษา'
       LIMIT 1 FOR UPDATE`,
      { academicYearId: round.academic_year_id, studentId: student.studentId },
    );
    if (!enrollmentRows[0]) {
      redirect("/student/sdq?error=scope");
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
    await connection.execute(
      `INSERT INTO audit_logs
        (actor_student_account_id,action,entity_table,entity_id,new_values)
       VALUES(:accountId,'submit_sdq_assessment','sdq_assessments',:assessmentId,
        JSON_OBJECT('round_id',:roundId,'student_id',:studentId,'evaluator_role',:evaluatorRole))`,
      {
        accountId: student.id,
        assessmentId,
        evaluatorRole,
        roundId: round.id,
        studentId: student.studentId,
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  return {
    message: "ส่งแบบประเมินเรียบร้อยแล้ว",
    ok: true,
    redirectTo: "/student/sdq/results?success=submitted",
  };
}

export async function submitTeacherSdqAction(formData: FormData) {
  const user = await requireRole(["admin", "teacher", "trainee"]);
  const studentId = validatedOrRedirect(
    () => requiredPositiveInteger(formData.get("studentId"), "STUDENT_ID"),
    "/sdq/teacher?error=student",
  );

  const score = scoreFormOrRedirect(formData, `/sdq/teacher/assess/${studentId}`);
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const round = await getOpenRound(connection);

    if (!round) {
      redirect(`/sdq/teacher/assess/${studentId}?error=round`);
    }

    const [scopeRows] = await connection.execute<RowDataPacket[]>(
      `SELECT s.id
       FROM students s
       INNER JOIN student_enrollments se
        ON se.student_id=s.id AND se.academic_year_id=:academicYearId
       INNER JOIN classrooms c ON c.id=se.classroom_id
       WHERE s.id=:studentId
        AND s.deleted_at IS NULL
        AND se.status='กำลังศึกษา'
        AND (:isAdmin=TRUE OR EXISTS (
          SELECT 1 FROM classroom_advisors ca
          WHERE ca.classroom_id=c.id AND ca.teacher_user_id=:teacherId
        ))
       LIMIT 1 FOR UPDATE`,
      {
        academicYearId: round.academic_year_id,
        isAdmin: user.role === "admin",
        studentId,
        teacherId: user.id,
      },
    );

    if (!scopeRows[0]) {
      redirect("/sdq/teacher?error=scope");
    }

    const [existingRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id
       FROM sdq_assessments
       WHERE round_id = :roundId
        AND student_id = :studentId
        AND evaluator_role = 'teacher'
        AND status = 'submitted'
       LIMIT 1 FOR UPDATE`,
      { roundId: round.id, studentId },
    );

    if (existingRows[0]) {
      redirect(`/sdq/teacher/assess/${studentId}?error=duplicate`);
    }

    const evaluatorName = requiredText(
      `${user.prefix ?? ""}${user.firstname} ${user.lastname}`,
      "EVALUATOR_NAME",
      150,
    );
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
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
       VALUES(:teacherId,'submit_sdq_assessment','sdq_assessments',:assessmentId,
        JSON_OBJECT('round_id',:roundId,'student_id',:studentId,'evaluator_role','teacher'))`,
      { assessmentId, roundId: round.id, studentId, teacherId: user.id },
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
  const invalidPath = "/admin/sdq/rounds?error=invalid";
  const academicYearId = validatedOrRedirect(
    () => requiredPositiveInteger(formData.get("academicYearId"), "ACADEMIC_YEAR_ID"),
    invalidPath,
  );
  const termId = validatedOrRedirect(
    () => optionalPositiveInteger(formData.get("termId"), "TERM_ID"),
    invalidPath,
  );
  const name = validatedOrRedirect(
    () => requiredText(formData.get("name"), "SDQ_ROUND_NAME", 120),
    invalidPath,
  );
  const startsOn = validatedOrRedirect(() => optionalDate(formData.get("startsOn"), "STARTS_ON"), invalidPath);
  const endsOn = validatedOrRedirect(() => optionalDate(formData.get("endsOn"), "ENDS_ON"), invalidPath);
  const status = String(formData.get("status") ?? "draft");

  if (
    !startsOn
    || !endsOn
    || !["draft", "open"].includes(status)
  ) {
    redirect("/admin/sdq/rounds?error=invalid");
  }

  if (endsOn < startsOn) {
    redirect("/admin/sdq/rounds?error=dates");
  }

  const connection = await db.getConnection();
  let lockAcquired = false;

  try {
    await connection.beginTransaction();
    lockAcquired = await acquireSdqRoundMutationLock(connection);
    if (!lockAcquired) redirect("/admin/sdq/rounds?error=busy");

    const [yearRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id,DATE_FORMAT(starts_on,'%Y-%m-%d') starts_on,
              DATE_FORMAT(ends_on,'%Y-%m-%d') ends_on
       FROM academic_years WHERE id=:academicYearId FOR UPDATE`,
      { academicYearId },
    );
    if (!yearRows[0]) redirect("/admin/sdq/rounds?error=configuration");

    const [termRows] = termId
      ? await connection.execute<RowDataPacket[]>(
          `SELECT academic_year_id,DATE_FORMAT(starts_on,'%Y-%m-%d') starts_on,
                  DATE_FORMAT(ends_on,'%Y-%m-%d') ends_on
           FROM terms WHERE id=:termId FOR UPDATE`,
          { termId },
        )
      : [[] as RowDataPacket[], []];
    if (termId && !termRows[0]) redirect("/admin/sdq/rounds?error=configuration");

    const configurationValid = isSdqRoundConfigurationValid(
      { academicYearId, endsOn, startsOn },
      {
        academicYearId: Number(yearRows[0].id),
        endsOn: String(yearRows[0].ends_on),
        startsOn: String(yearRows[0].starts_on),
      },
      termRows[0]
        ? {
            academicYearId: Number(termRows[0].academic_year_id),
            endsOn: String(termRows[0].ends_on),
            startsOn: String(termRows[0].starts_on),
          }
        : null,
    );
    if (!configurationValid) redirect("/admin/sdq/rounds?error=configuration");

    if (status === "open") {
      const [overlapRows] = await connection.execute<RowDataPacket[]>(
        `SELECT id
         FROM sdq_rounds
         WHERE status = 'open'
          AND starts_on <= :endsOn
          AND ends_on >= :startsOn
         LIMIT 1 FOR UPDATE`,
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
       VALUES(:adminId, 'create_sdq_round', 'sdq_rounds', :roundId,
        JSON_OBJECT('name',:name,'academic_year_id',:academicYearId,'term_id',:termId,
          'starts_on',:startsOn,'ends_on',:endsOn,'status',:status))`,
      {
        academicYearId,
        adminId: admin.id,
        endsOn,
        name,
        roundId: result.insertId,
        startsOn,
        status,
        termId,
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    if (lockAcquired) {
      await releaseSdqRoundMutationLock(connection).catch(() => undefined);
    }
    connection.release();
  }

  return {
    message: "สร้างรอบประเมินเรียบร้อยแล้ว",
    ok: true,
    redirectTo: "/admin/sdq/rounds?success=created",
  };
}

export async function updateSdqRoundStatusAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const roundId = validatedOrRedirect(
    () => requiredPositiveInteger(formData.get("roundId"), "SDQ_ROUND_ID"),
    "/admin/sdq/rounds?error=invalid",
  );
  const status = String(formData.get("status") ?? "");

  if (!["draft", "open", "closed", "archived"].includes(status)) {
    redirect("/admin/sdq/rounds?error=invalid");
  }

  const connection = await db.getConnection();
  let lockAcquired = false;
  try {
    await connection.beginTransaction();
    lockAcquired = await acquireSdqRoundMutationLock(connection);
    if (!lockAcquired) redirect("/admin/sdq/rounds?error=busy");

    const [targetRows] = await connection.execute<RowDataPacket[]>(
      `SELECT r.id,r.status,r.academic_year_id,r.term_id,
              DATE_FORMAT(r.starts_on,'%Y-%m-%d') starts_on,
              DATE_FORMAT(r.ends_on,'%Y-%m-%d') ends_on,
              ay.id year_id,
              DATE_FORMAT(ay.starts_on,'%Y-%m-%d') year_starts_on,
              DATE_FORMAT(ay.ends_on,'%Y-%m-%d') year_ends_on,
              t.academic_year_id term_academic_year_id,
              DATE_FORMAT(t.starts_on,'%Y-%m-%d') term_starts_on,
              DATE_FORMAT(t.ends_on,'%Y-%m-%d') term_ends_on
       FROM sdq_rounds r
       INNER JOIN academic_years ay ON ay.id=r.academic_year_id
       LEFT JOIN terms t ON t.id=r.term_id
       WHERE r.id=:roundId
       FOR UPDATE`,
      { roundId },
    );
    const target = targetRows[0];
    if (!target) redirect("/admin/sdq/rounds?error=not-found");

    if (status === "open") {
      const configurationValid = isSdqRoundConfigurationValid(
        {
          academicYearId: Number(target.academic_year_id),
          endsOn: String(target.ends_on),
          startsOn: String(target.starts_on),
        },
        {
          academicYearId: Number(target.year_id),
          endsOn: String(target.year_ends_on),
          startsOn: String(target.year_starts_on),
        },
        target.term_id
          ? {
              academicYearId: Number(target.term_academic_year_id),
              endsOn: String(target.term_ends_on),
              startsOn: String(target.term_starts_on),
            }
          : null,
      );
      if (!configurationValid) redirect("/admin/sdq/rounds?error=configuration");

      const [overlapRows] = await connection.execute<RowDataPacket[]>(
        `SELECT id FROM sdq_rounds
         WHERE status='open'
          AND id<>:roundId
          AND starts_on<=:endsOn
          AND ends_on>=:startsOn
         LIMIT 1 FOR UPDATE`,
        { endsOn: target.ends_on, roundId, startsOn: target.starts_on },
      );

      if (overlapRows[0]) redirect("/admin/sdq/rounds?error=overlap");
    }

    if (String(target.status) !== status) {
      const [result] = await connection.execute<ResultSetHeader>(
        `UPDATE sdq_rounds SET status=:status WHERE id=:roundId`,
        { roundId, status },
      );
      if (result.affectedRows !== 1) redirect("/admin/sdq/rounds?error=not-found");
      await connection.execute(
        `INSERT INTO audit_logs
          (actor_user_id,action,entity_table,entity_id,old_values,new_values)
         VALUES(:adminId,'update_sdq_round_status','sdq_rounds',:roundId,
          JSON_OBJECT('status',:oldStatus),JSON_OBJECT('status',:status))`,
        { adminId: admin.id, oldStatus: target.status, roundId, status },
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    if (lockAcquired) {
      await releaseSdqRoundMutationLock(connection).catch(() => undefined);
    }
    connection.release();
  }

  return {
    message: "บันทึกสถานะรอบประเมินเรียบร้อยแล้ว",
    ok: true,
    redirectTo: "/admin/sdq/rounds?success=updated",
  };
}

export async function voidSdqAssessmentAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const assessmentId = validatedOrRedirect(
    () => requiredPositiveInteger(formData.get("assessmentId"), "SDQ_ASSESSMENT_ID"),
    "/admin/sdq?error=invalid",
  );
  const reason = validatedOrRedirect(
    () => requiredText(formData.get("reason"), "REASON", 255),
    "/admin/sdq?error=invalid",
  );

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT status FROM sdq_assessments WHERE id=:assessmentId FOR UPDATE`,
      { assessmentId },
    );
    if (!rows[0] || String(rows[0].status) !== "submitted") {
      redirect("/admin/sdq?error=not-found");
    }
    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE sdq_assessments
       SET status='voided',voided_at=NOW(),voided_by_user_id=:adminId,void_reason=:reason
       WHERE id=:assessmentId AND status='submitted'`,
      { adminId: admin.id, assessmentId, reason },
    );
    if (result.affectedRows !== 1) redirect("/admin/sdq?error=not-found");
    await connection.execute(
      `INSERT INTO audit_logs
        (actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'void_sdq_assessment','sdq_assessments',:assessmentId,
        JSON_OBJECT('status','submitted'),JSON_OBJECT('status','voided'),:reason)`,
      { adminId: admin.id, assessmentId, reason },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  return {
    message: "เปิดให้ประเมินใหม่เรียบร้อยแล้ว",
    ok: true,
    redirectTo: "/admin/sdq?success=voided",
  };
}
