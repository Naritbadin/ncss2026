"use server";

import type { RowDataPacket } from "mysql2";
import { revalidatePath } from "next/cache";

import {
  nullableDate,
  nullableDecimal,
  nullableNumber,
  nullableText,
  nullableUnsignedInteger,
  upsertStudentAddress,
  upsertStudentParent,
} from "@/actions/people-form";
import { auditJson } from "@/lib/audit-policy";
import { requireStudentReady, setSession } from "@/lib/auth";
import { withTransaction } from "@/lib/db-transaction";
import {
  optionalCitizenId,
  optionalEmail,
  optionalPhone,
} from "@/lib/form-validation";
import { bangkokNow, BANGKOK_DATE_SQL } from "@/lib/school-time";
import { isStudentBirthDateAllowed } from "@/lib/student-birthdate-access";
import { studentProfileErrorFeedback } from "@/lib/student-profile-feedback";

export type StudentProfileActionState = {
  message: string;
  ok: boolean;
  sectionId: "identity" | "health" | "addresses" | "family" | "parents" | null;
  sectionLabel: string | null;
};

type ReadyStudentAccount = Awaited<ReturnType<typeof requireStudentReady>>;

export async function updateStudentSelfProfileWorkflowAction(
  _previousState: StudentProfileActionState,
  formData: FormData,
): Promise<StudentProfileActionState> {
  const account = await requireStudentReady();
  try {
    await updateStudentSelfProfile(account, formData);
    return { message: "บันทึกข้อมูลโปรไฟล์เรียบร้อยแล้ว", ok: true, sectionId: null, sectionLabel: null };
  } catch (error) {
    return { ...studentProfileErrorFeedback(error), ok: false };
  }
}

async function updateStudentSelfProfile(account: ReadyStudentAccount, formData: FormData) {
  const citizenId = optionalCitizenId(formData.get("citizenId"), "STUDENT_CITIZEN_ID");
  const nickname = nullableText(formData.get("nickname"), "STUDENT_NICKNAME", 80);
  const prefixEn = nullableText(formData.get("prefixEn"), "STUDENT_PREFIX_EN", 20);
  const firstnameEn = nullableText(formData.get("firstnameEn"), "STUDENT_FIRSTNAME_EN", 100);
  const lastnameEn = nullableText(formData.get("lastnameEn"), "STUDENT_LASTNAME_EN", 100);
  const gender = nullableText(formData.get("gender"), "STUDENT_GENDER", 1);
  const birthDate = nullableDate(formData.get("birthDate"), "STUDENT_BIRTH_DATE");
  const bloodType = nullableText(formData.get("bloodType"), "STUDENT_BLOOD_TYPE", 5);
  const ethnicityId = nullableNumber(formData.get("ethnicityId"), "ETHNICITY_ID");
  const nationalityId = nullableNumber(formData.get("nationalityId"), "NATIONALITY_ID");
  const religionId = nullableNumber(formData.get("religionId"), "RELIGION_ID");
  const phoneNumber = optionalPhone(formData.get("primaryPhoneNumber"), "STUDENT_PHONE");
  const email = optionalEmail(formData.get("email"), "STUDENT_EMAIL");
  const lineId = nullableText(formData.get("lineId"), "STUDENT_LINE_ID", 80);
  const talent = nullableText(formData.get("talent"), "STUDENT_TALENT", 255);
  const olderBrotherCount = nullableUnsignedInteger(formData.get("olderBrotherCount"), "OLDER_BROTHER_COUNT");
  const youngerBrotherCount = nullableUnsignedInteger(formData.get("youngerBrotherCount"), "YOUNGER_BROTHER_COUNT");
  const olderSisterCount = nullableUnsignedInteger(formData.get("olderSisterCount"), "OLDER_SISTER_COUNT");
  const youngerSisterCount = nullableUnsignedInteger(formData.get("youngerSisterCount"), "YOUNGER_SISTER_COUNT");
  const siblingsStudyingCount = nullableUnsignedInteger(formData.get("siblingsStudyingCount"), "SIBLINGS_STUDYING_COUNT");
  const siblingOrder = nullableUnsignedInteger(formData.get("siblingOrder"), "SIBLING_ORDER");
  const familyMonthlyIncome = nullableDecimal(formData.get("familyMonthlyIncome"), "FAMILY_MONTHLY_INCOME");
  const parentsMaritalStatus = nullableText(formData.get("parentsMaritalStatus"), "PARENTS_MARITAL_STATUS", 80);
  const weightKg = nullableDecimal(formData.get("weightKg"), "WEIGHT_KG", 999.99);
  const heightCm = nullableDecimal(formData.get("heightCm"), "HEIGHT_CM", 999.99);

  if (gender && !["M", "F"].includes(gender)) throw new Error("INVALID_STUDENT_GENDER");
  if (!birthDate || !isStudentBirthDateAllowed(birthDate, bangkokNow().date)) {
    throw new Error("INVALID_STUDENT_BIRTH_DATE");
  }

  const newSessionVersion = await withTransaction(async (connection) => {
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT citizen_id,prefix_id,prefix,firstname,lastname,nickname,prefix_en,firstname_en,lastname_en,
              gender,DATE_FORMAT(birth_date,'%Y-%m-%d') birth_date,blood_type,
              ethnicity_id,nationality_id,religion_id,primary_phone_number,email,line_id,
              talent,older_brother_count,younger_brother_count,older_sister_count,younger_sister_count,
              siblings_studying_count,sibling_order,family_monthly_income,parents_marital_status
       FROM students
       WHERE id=:studentId AND deleted_at IS NULL
       FOR UPDATE`,
      { studentId: account.studentId },
    );
    if (!rows[0]) throw new Error("STUDENT_NOT_FOUND");

    const newValues = {
      birthDate,
      bloodType,
      citizenId,
      email,
      ethnicityId,
      familyMonthlyIncome,
      firstnameEn,
      gender,
      heightCm,
      lastnameEn,
      lineId,
      nationalityId,
      nickname,
      olderBrotherCount,
      olderSisterCount,
      parentsMaritalStatus,
      phoneNumber,
      prefixEn,
      religionId,
      siblingOrder,
      siblingsStudyingCount,
      talent,
      weightKg,
      youngerBrotherCount,
      youngerSisterCount,
    };

    await connection.execute(
      `UPDATE students
       SET citizen_id=:citizenId,nickname=:nickname,prefix_en=:prefixEn,
           firstname_en=:firstnameEn,lastname_en=:lastnameEn,
           gender=:gender,birth_date=:birthDate,blood_type=:bloodType,
           ethnicity_id=:ethnicityId,nationality_id=:nationalityId,
           religion_id=:religionId,primary_phone_number=:phoneNumber,email=:email,line_id=:lineId,
           talent=:talent,older_brother_count=:olderBrotherCount,younger_brother_count=:youngerBrotherCount,
           older_sister_count=:olderSisterCount,younger_sister_count=:youngerSisterCount,
           siblings_studying_count=:siblingsStudyingCount,sibling_order=:siblingOrder,
           family_monthly_income=:familyMonthlyIncome,parents_marital_status=:parentsMaritalStatus
       WHERE id=:studentId AND deleted_at IS NULL`,
      { ...newValues, studentId: account.studentId },
    );

    let refreshedSessionVersion: number | null = null;
    const previousBirthDate = rows[0].birth_date ? String(rows[0].birth_date) : null;
    if (previousBirthDate !== birthDate) {
      await connection.execute(
        `UPDATE student_accounts
         SET session_version=session_version+1
         WHERE id=:studentAccountId AND student_id=:studentId`,
        { studentAccountId: account.id, studentId: account.studentId },
      );
      const [accountRows] = await connection.execute<RowDataPacket[]>(
        `SELECT session_version
         FROM student_accounts
         WHERE id=:studentAccountId AND student_id=:studentId
         LIMIT 1`,
        { studentAccountId: account.id, studentId: account.studentId },
      );
      if (!accountRows[0]) throw new Error("STUDENT_ACCOUNT_NOT_FOUND");
      refreshedSessionVersion = Number(accountRows[0].session_version);
    }

    const [activeTerms] = await connection.execute<RowDataPacket[]>(
      `SELECT t.id term_id,t.academic_year_id
       FROM terms t
       INNER JOIN academic_years ay ON ay.id=t.academic_year_id
       WHERE ay.is_active=TRUE AND t.is_active=TRUE
       LIMIT 1`,
    );
    const [healthRows] = activeTerms[0]
      ? await connection.execute<RowDataPacket[]>(
          `SELECT id FROM student_health_records
           WHERE student_id=:studentId AND term_id=:termId AND deleted_at IS NULL
           LIMIT 1`,
          { studentId: account.studentId, termId: activeTerms[0].term_id },
        )
      : [[]];
    if (activeTerms[0] && (healthRows[0] || weightKg !== null || heightCm !== null)) {
      await connection.execute(
        `INSERT INTO student_health_records(student_id,academic_year_id,term_id,weight_kg,height_cm,recorded_at)
         VALUES(:studentId,:academicYearId,:termId,:weightKg,:heightCm,${BANGKOK_DATE_SQL})
         ON DUPLICATE KEY UPDATE weight_kg=VALUES(weight_kg),height_cm=VALUES(height_cm),
           recorded_at=VALUES(recorded_at),deleted_at=NULL,deleted_by_user_id=NULL,delete_reason=NULL`,
        {
          academicYearId: activeTerms[0].academic_year_id,
          heightCm,
          studentId: account.studentId,
          termId: activeTerms[0].term_id,
          weightKg,
        },
      );
    }

    const registeredAddress = await upsertStudentAddress(
      connection,
      formData,
      account.studentId,
      "ตามทะเบียนบ้าน",
      "registered",
    );
    const currentAddress = await upsertStudentAddress(
      connection,
      formData,
      account.studentId,
      "ปัจจุบัน",
      "current",
    );
    const father = await upsertStudentParent(connection, formData, account.studentId, "father", "บิดา");
    const mother = await upsertStudentParent(connection, formData, account.studentId, "mother", "มารดา");
    const guardian = await upsertStudentParent(connection, formData, account.studentId, "guardian", "ผู้ปกครอง");

    await connection.execute(
      `INSERT INTO audit_logs
        (actor_student_account_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:studentAccountId,'student_self_profile_update','students',:studentId,:oldValues,:newValues,
              'student self-service')`,
      {
        newValues: auditJson({ ...newValues, currentAddress, father, guardian, mother, registeredAddress }),
        oldValues: auditJson(rows[0]),
        studentAccountId: account.id,
        studentId: account.studentId,
      },
    );

    return refreshedSessionVersion;
  });

  if (newSessionVersion !== null) {
    await setSession(account.id, newSessionVersion, "student");
  }

  revalidatePath("/student");
  revalidatePath("/student/card");
  revalidatePath("/student/profile");
  revalidatePath("/student-access");
  revalidatePath("/admin/data-health");
  revalidatePath(`/people/students/${account.studentId}`);
  revalidatePath(`/information/students/${account.studentId}`);
}
