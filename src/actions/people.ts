"use server";

import { revalidatePath } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

import {
  legacyStudentStatus,
  lookupName,
  nullableDate,
  nullableDecimal,
  nullableNumber,
  nullableText,
  nullableUnsignedInteger,
  requiredNumber,
  upsertStudentAddress,
  upsertStudentParent,
} from "@/actions/people-form";
import { auditJson } from "@/lib/audit-policy";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  optionalCitizenId,
  optionalEmail,
  optionalPhone,
  requiredText as validatedRequiredText,
} from "@/lib/form-validation";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";
import { assertStaffAccessChangeKeepsAdmin, type StaffSystemRole } from "@/lib/staff-role";

export async function updateStudentProfileAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = requiredNumber(formData.get("studentId"), "STUDENT_ID");
  const studentCode = validatedRequiredText(formData.get("studentCode"), "STUDENT_CODE", 15);
  const prefix = validatedRequiredText(formData.get("prefix"), "PREFIX", 20);
  const firstname = validatedRequiredText(formData.get("firstname"), "FIRSTNAME", 100);
  const lastname = validatedRequiredText(formData.get("lastname"), "LASTNAME", 100);
  const reason = validatedRequiredText(formData.get("reason"), "REASON", 255);
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(`SELECT student_code,prefix,firstname,lastname FROM students WHERE id=:id FOR UPDATE`,{id});
    if (!rows[0]) throw new Error("STUDENT_NOT_FOUND");
    await connection.execute(`UPDATE students SET student_code=:studentCode,prefix=:prefix,firstname=:firstname,lastname=:lastname WHERE id=:id`,{id,studentCode,prefix,firstname,lastname});
    await connection.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason) VALUES(:adminId,'edit_student_profile','students',:id,JSON_OBJECT('student_code',:oldCode,'prefix',:oldPrefix,'firstname',:oldFirstname,'lastname',:oldLastname),JSON_OBJECT('student_code',:studentCode,'prefix',:prefix,'firstname',:firstname,'lastname',:lastname),:reason)`,{adminId:admin.id,id,oldCode:rows[0].student_code,oldPrefix:rows[0].prefix,oldFirstname:rows[0].firstname,oldLastname:rows[0].lastname,studentCode,prefix,firstname,lastname,reason});
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
  revalidatePath("/admin/people"); revalidatePath("/reports/attendance"); revalidatePath(`/reports/attendance/students/${id}`);
}

export async function updateStudentProfileDetailsAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = requiredNumber(formData.get("studentId"), "STUDENT_ID");
  const studentCode = validatedRequiredText(formData.get("studentCode"), "STUDENT_CODE", 15);
  const citizenId = optionalCitizenId(formData.get("citizenId"), "STUDENT_CITIZEN_ID");
  const prefixId = requiredNumber(formData.get("prefixId"), "PREFIX_ID");
  const firstname = validatedRequiredText(formData.get("firstname"), "STUDENT_FIRSTNAME", 100);
  const lastname = validatedRequiredText(formData.get("lastname"), "STUDENT_LASTNAME", 100);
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
  const currentStatusCode = nullableText(formData.get("currentStatusCode"), "STUDENT_STATUS", 40) ?? "studying";
  const admissionDate = nullableDate(formData.get("admissionDate"), "STUDENT_ADMISSION_DATE");
  const admissionAcademicYearId = nullableNumber(formData.get("admissionAcademicYearId"), "ADMISSION_YEAR_ID");
  const previousSchoolName = nullableText(formData.get("previousSchoolName"), "PREVIOUS_SCHOOL", 200);
  const graduationDate = nullableDate(formData.get("graduationDate"), "STUDENT_GRADUATION_DATE");
  const exitReason = nullableText(formData.get("exitReason"), "STUDENT_EXIT_REASON", 255);
  const primaryPhoneNumber = optionalPhone(formData.get("primaryPhoneNumber"), "STUDENT_PHONE");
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
  const disadvantageStatus = nullableText(formData.get("disadvantageStatus"), "DISADVANTAGE_STATUS", 255);
  const weightKg = nullableDecimal(formData.get("weightKg"), "WEIGHT_KG", 999.99);
  const heightCm = nullableDecimal(formData.get("heightCm"), "HEIGHT_CM", 999.99);
  const reason = validatedRequiredText(formData.get("reason"), "REASON", 255);

  if (gender && !["M", "F"].includes(gender)) throw new Error("INVALID_STUDENT_GENDER");
  if (!["studying", "transferred", "dropped_out", "suspended", "graduated"].includes(currentStatusCode)) {
    throw new Error("INVALID_STUDENT_STATUS");
  }

  const status = legacyStudentStatus(currentStatusCode);

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const prefix = await lookupName(connection, "ref_prefixes", prefixId);
    const newValues = {
      admissionAcademicYearId,
      admissionDate,
      birthDate,
      bloodType,
      citizenId,
      currentStatusCode,
      disadvantageStatus,
      email,
      exitReason,
      familyMonthlyIncome,
      firstname,
      firstnameEn,
      gender,
      graduationDate,
      heightCm,
      lastname,
      lastnameEn,
      lineId,
      nationalityId,
      nickname,
      olderBrotherCount,
      olderSisterCount,
      parentsMaritalStatus,
      prefix,
      prefixEn,
      prefixId,
      previousSchoolName,
      primaryPhoneNumber,
      religionId,
      siblingOrder,
      siblingsStudyingCount,
      status,
      studentCode,
      talent,
      ethnicityId,
      weightKg,
      youngerBrotherCount,
      youngerSisterCount,
    };
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT student_code,citizen_id,prefix,firstname,lastname,prefix_en,firstname_en,lastname_en,
              nickname,gender,DATE_FORMAT(birth_date,'%Y-%m-%d') birth_date,blood_type,
              ethnicity_id,nationality_id,religion_id,status,prefix_id,
              current_status_code,DATE_FORMAT(admission_date,'%Y-%m-%d') admission_date,
              admission_academic_year_id,previous_school_name,DATE_FORMAT(graduation_date,'%Y-%m-%d') graduation_date,
              exit_reason,primary_phone_number,email,line_id,talent,
              older_brother_count,younger_brother_count,older_sister_count,younger_sister_count,
              siblings_studying_count,sibling_order,family_monthly_income,parents_marital_status,disadvantage_status
       FROM students
       WHERE id=:id AND deleted_at IS NULL
       FOR UPDATE`,
      { id },
    );
    if (!rows[0]) throw new Error("STUDENT_NOT_FOUND");
    const previousStatusCode = String(
      rows[0].current_status_code ?? (rows[0].status === "กำลังศึกษา" ? "studying" : "inactive"),
    );

    await connection.execute(
      `UPDATE students
       SET student_code=:studentCode,citizen_id=:citizenId,prefix_id=:prefixId,prefix=:prefix,
           firstname=:firstname,lastname=:lastname,prefix_en=:prefixEn,firstname_en=:firstnameEn,
           lastname_en=:lastnameEn,nickname=:nickname,gender=:gender,birth_date=:birthDate,
           blood_type=:bloodType,ethnicity_id=:ethnicityId,nationality_id=:nationalityId,religion_id=:religionId,
           status=:status,current_status_code=:currentStatusCode,admission_date=:admissionDate,
           admission_academic_year_id=:admissionAcademicYearId,previous_school_name=:previousSchoolName,
           graduation_date=:graduationDate,exit_reason=:exitReason,
           primary_phone_number=:primaryPhoneNumber,email=:email,line_id=:lineId,talent=:talent,
           older_brother_count=:olderBrotherCount,younger_brother_count=:youngerBrotherCount,
           older_sister_count=:olderSisterCount,younger_sister_count=:youngerSisterCount,
           siblings_studying_count=:siblingsStudyingCount,sibling_order=:siblingOrder,
           family_monthly_income=:familyMonthlyIncome,parents_marital_status=:parentsMaritalStatus,
           disadvantage_status=:disadvantageStatus
       WHERE id=:id`,
      {
        admissionAcademicYearId,
        admissionDate,
        birthDate,
        bloodType,
        citizenId,
        currentStatusCode,
        disadvantageStatus,
        email,
        ethnicityId,
        exitReason,
        familyMonthlyIncome,
        firstname,
        firstnameEn,
        gender,
        graduationDate,
        id,
        lastname,
        lastnameEn,
        lineId,
        nationalityId,
        nickname,
        olderBrotherCount,
        olderSisterCount,
        parentsMaritalStatus,
        prefix,
        prefixEn,
        prefixId,
        previousSchoolName,
        primaryPhoneNumber,
        religionId,
        siblingOrder,
        siblingsStudyingCount,
        status,
        studentCode,
        talent,
        youngerBrotherCount,
        youngerSisterCount,
      },
    );

    const previousBirthDate = rows[0].birth_date ? String(rows[0].birth_date) : null;
    if (previousBirthDate !== birthDate) {
      await connection.execute(
        `UPDATE student_accounts
         SET session_version=session_version+1
         WHERE student_id=:id`,
        { id },
      );
    }

    const [activeTerms] = await connection.execute<RowDataPacket[]>(
      `SELECT t.id term_id,t.academic_year_id
       FROM terms t
       INNER JOIN academic_years ay ON ay.id=t.academic_year_id
       WHERE ay.is_active=TRUE AND t.is_active=TRUE
       LIMIT 1`,
    );
    if (activeTerms[0] && (weightKg !== null || heightCm !== null)) {
      await connection.execute(
        `INSERT INTO student_health_records(student_id,academic_year_id,term_id,weight_kg,height_cm,recorded_at)
         VALUES(:id,:academicYearId,:termId,:weightKg,:heightCm,${BANGKOK_DATE_SQL})
         ON DUPLICATE KEY UPDATE weight_kg=VALUES(weight_kg),height_cm=VALUES(height_cm),recorded_at=VALUES(recorded_at),
           deleted_at=NULL,deleted_by_user_id=NULL,delete_reason=NULL`,
        { academicYearId: activeTerms[0].academic_year_id, heightCm, id, termId: activeTerms[0].term_id, weightKg },
      );
    }

    if (previousStatusCode !== currentStatusCode) {
      await connection.execute(
        `INSERT INTO student_status_history
          (student_id,academic_year_id,old_status_code,new_status_code,changed_on,reason,actor_user_id)
         VALUES(:id,:academicYearId,:oldStatusCode,:newStatusCode,${BANGKOK_DATE_SQL},:reason,:adminId)`,
        {
          academicYearId: admissionAcademicYearId ?? activeTerms[0]?.academic_year_id ?? null,
          adminId: admin.id,
          id,
          newStatusCode: currentStatusCode,
          oldStatusCode: previousStatusCode,
          reason,
        },
      );
    }

    const registeredAddress = await upsertStudentAddress(connection, formData, id, "ตามทะเบียนบ้าน", "registered");
    const currentAddress = await upsertStudentAddress(connection, formData, id, "ปัจจุบัน", "current");
    const father = await upsertStudentParent(connection, formData, id, "father", "บิดา");
    const mother = await upsertStudentParent(connection, formData, id, "mother", "มารดา");
    const guardian = await upsertStudentParent(connection, formData, id, "guardian", "ผู้ปกครอง");

    if (currentStatusCode !== "studying") {
      await connection.execute(
        `DELETE se FROM student_enrollments se
         INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
         WHERE se.student_id=:id`,
        { id },
      );
      await connection.execute(`UPDATE students SET class_level='',room=0 WHERE id=:id`, { id });
    }
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'edit_student_profile_details','students',:id,:oldValues,:newValues,:reason)`,
      {
        adminId: admin.id,
        id,
        oldValues: auditJson(rows[0]),
        newValues: auditJson({ ...newValues, currentAddress, father, guardian, mother, registeredAddress }),
        reason,
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/people");
  revalidatePath("/admin/people");
  revalidatePath(`/people/students/${id}`);
  revalidatePath("/reports/attendance");
  revalidatePath(`/reports/attendance/students/${id}`);
}

export async function updateTeacherProfileAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const userId = requiredNumber(formData.get("userId"), "USER_ID");
  const prefix = nullableText(formData.get("prefix"), "STAFF_PREFIX", 20);
  const firstname = validatedRequiredText(formData.get("firstname"), "STAFF_FIRSTNAME", 100);
  const lastname = validatedRequiredText(formData.get("lastname"), "STAFF_LASTNAME", 100);
  const positionName = nullableText(formData.get("positionName"), "STAFF_POSITION_NAME", 100);
  const phoneNumber = optionalPhone(formData.get("phoneNumber"), "STAFF_PHONE");
  const reason = validatedRequiredText(formData.get("reason"), "REASON", 255);
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(`SELECT u.prefix,u.firstname,u.lastname,t.position_name,t.phone_number FROM users u LEFT JOIN teachers t ON t.user_id=u.id WHERE u.id=:userId FOR UPDATE`,{userId});
    if (!rows[0]) throw new Error("TEACHER_NOT_FOUND");
    await connection.execute(`UPDATE users SET prefix=:prefix,firstname=:firstname,lastname=:lastname WHERE id=:userId`,{prefix,firstname,lastname,userId});
    await connection.execute(`UPDATE teachers SET prefix=:prefix,firstname=:firstname,lastname=:lastname,position_name=:positionName,phone_number=:phoneNumber WHERE user_id=:userId`,{prefix,firstname,lastname,positionName,phoneNumber,userId});
    await connection.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason) VALUES(:adminId,'edit_teacher_profile','users',:userId,JSON_OBJECT('prefix',:oldPrefix,'firstname',:oldFirstname,'lastname',:oldLastname,'position_name',:oldPosition,'phone_number','[protected]'),JSON_OBJECT('prefix',:prefix,'firstname',:firstname,'lastname',:lastname,'position_name',:positionName,'phone_number','[protected]'),:reason)`,{adminId:admin.id,userId,oldPrefix:rows[0].prefix,oldFirstname:rows[0].firstname,oldLastname:rows[0].lastname,oldPosition:rows[0].position_name,prefix,firstname,lastname,positionName,reason});
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
  revalidatePath("/admin/people"); revalidatePath("/reports/staff"); revalidatePath(`/reports/staff/people/${userId}`);
}

export async function updateOwnStaffProfile(formData: FormData) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const employeeCode = nullableText(formData.get("employeeCode"), "EMPLOYEE_CODE", 30);
  const citizenId = optionalCitizenId(formData.get("citizenId"), "STAFF_CITIZEN_ID");
  const prefixId = requiredNumber(formData.get("prefixId"), "PREFIX_ID");
  const firstname = validatedRequiredText(formData.get("firstname"), "STAFF_FIRSTNAME", 100);
  const lastname = validatedRequiredText(formData.get("lastname"), "STAFF_LASTNAME", 100);
  const nickname = nullableText(formData.get("nickname"), "STAFF_NICKNAME", 80);
  const birthDate = nullableDate(formData.get("birthDate"), "STAFF_BIRTH_DATE");
  const gender = nullableText(formData.get("gender"), "STAFF_GENDER", 1);
  const nationalityId = nullableNumber(formData.get("nationalityId"), "NATIONALITY_ID");
  const ethnicityId = nullableNumber(formData.get("ethnicityId"), "ETHNICITY_ID");
  const religionId = nullableNumber(formData.get("religionId"), "RELIGION_ID");
  const bloodType = nullableText(formData.get("bloodType"), "STAFF_BLOOD_TYPE", 5);
  const positionId = nullableNumber(formData.get("positionId"), "POSITION_ID");
  const primaryDepartmentId = nullableNumber(formData.get("primaryDepartmentId"), "DEPARTMENT_ID");
  const employmentType = nullableText(formData.get("employmentType"), "EMPLOYMENT_TYPE", 30);
  const hireDate = nullableDate(formData.get("hireDate"), "STAFF_HIRE_DATE");
  const retireDate = nullableDate(formData.get("retireDate"), "STAFF_RETIRE_DATE");
  const positionNumber = nullableText(formData.get("positionNumber"), "POSITION_NUMBER", 50);
  const personnelType = nullableText(formData.get("personnelType"), "PERSONNEL_TYPE", 80);
  const academicStanding = nullableText(formData.get("academicStanding"), "ACADEMIC_STANDING", 120);
  const appointedDate = nullableDate(formData.get("appointedDate"), "APPOINTED_DATE");
  const schoolStartDate = nullableDate(formData.get("schoolStartDate"), "SCHOOL_START_DATE");
  const currentPositionAppointedDate = nullableDate(
    formData.get("currentPositionAppointedDate"),
    "CURRENT_POSITION_APPOINTED_DATE",
  );
  const salary = nullableDecimal(formData.get("salary"), "SALARY");
  const teacherLicenseNo = nullableText(formData.get("teacherLicenseNo"), "TEACHER_LICENSE_NO", 50);
  const teacherLicenseExpiresOn = nullableDate(formData.get("teacherLicenseExpiresOn"), "TEACHER_LICENSE_EXPIRES_ON");
  const educationLevel = nullableText(formData.get("educationLevel"), "EDUCATION_LEVEL", 120);
  const highestQualification = nullableText(formData.get("highestQualification"), "HIGHEST_QUALIFICATION", 150);
  const major = nullableText(formData.get("major"), "MAJOR", 150);
  const minor = nullableText(formData.get("minor"), "MINOR", 150);
  const institutionName = nullableText(formData.get("institutionName"), "INSTITUTION_NAME", 200);
  const educationGraduationDate = nullableDate(formData.get("educationGraduationDate"), "EDUCATION_GRADUATION_DATE");
  const currentAddress = nullableText(formData.get("currentAddress"), "CURRENT_ADDRESS", 2_000);
  const houseNo = nullableText(formData.get("houseNo"), "STAFF_HOUSE_NO", 50);
  const phoneNumber = optionalPhone(formData.get("phoneNumber"), "STAFF_PHONE");
  const email = optionalEmail(formData.get("email"), "STAFF_EMAIL");
  const facebookAccount = nullableText(formData.get("facebookAccount"), "FACEBOOK_ACCOUNT", 150);
  const lineId = nullableText(formData.get("lineId"), "STAFF_LINE_ID", 80);
  const maritalStatus = nullableText(formData.get("maritalStatus"), "MARITAL_STATUS", 80);
  const spouseName = nullableText(formData.get("spouseName"), "SPOUSE_NAME", 150);
  const spouseOccupation = nullableText(formData.get("spouseOccupation"), "SPOUSE_OCCUPATION", 150);
  const childCount = nullableUnsignedInteger(formData.get("childCount"), "CHILD_COUNT");
  const fatherName = nullableText(formData.get("fatherName"), "FATHER_NAME", 150);
  const motherName = nullableText(formData.get("motherName"), "MOTHER_NAME", 150);

  const employmentTypes = ["civil_servant", "government_employee", "permanent_employee", "temporary_employee", "contractor", "other"];

  if (employmentType && !employmentTypes.includes(employmentType)) throw new Error("INVALID_OWN_EMPLOYMENT_TYPE");
  if (gender && !["M", "F", "X"].includes(gender)) throw new Error("INVALID_OWN_STAFF_GENDER");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const prefix = await lookupName(connection, "ref_prefixes", prefixId);
    const positionName = positionId ? await lookupName(connection, "staff_positions", positionId) : null;
    if (user.role === "trainee") {
      if (!positionId) throw new Error("TRAINEE_PROFILE_POLICY");
      const [positions] = await connection.execute<RowDataPacket[]>(
        `SELECT code FROM staff_positions WHERE id=:positionId AND is_active=TRUE LIMIT 1`,
        { positionId },
      );
      if (String(positions[0]?.code ?? "") !== "trainee" || employmentType !== "temporary_employee") {
        throw new Error("TRAINEE_PROFILE_POLICY");
      }
    }
    const newValues = {
      academicStanding,
      appointedDate,
      birthDate,
      bloodType,
      childCount,
      citizenId,
      currentAddress,
      currentPositionAppointedDate,
      educationGraduationDate,
      educationLevel,
      email,
      employeeCode,
      employmentType,
      ethnicityId,
      facebookAccount,
      fatherName,
      firstname,
      gender,
      hireDate,
      highestQualification,
      houseNo,
      institutionName,
      lastname,
      lineId,
      major,
      maritalStatus,
      minor,
      motherName,
      nationalityId,
      nickname,
      phoneNumber,
      positionId,
      positionName,
      positionNumber,
      prefix,
      prefixId,
      primaryDepartmentId,
      religionId,
      retireDate,
      salary,
      schoolStartDate,
      spouseName,
      spouseOccupation,
      teacherLicenseExpiresOn,
      teacherLicenseNo,
      personnelType,
    };
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT u.prefix,u.firstname,u.lastname,
              t.id teacher_id,t.employee_code,t.citizen_id,t.prefix_id,t.position_id,t.position_name,
              t.primary_department_id,t.employment_type,t.employment_status,
              DATE_FORMAT(t.hire_date,'%Y-%m-%d') hire_date,
              DATE_FORMAT(t.retire_date,'%Y-%m-%d') retire_date,
              t.nickname,DATE_FORMAT(t.birth_date,'%Y-%m-%d') birth_date,t.gender,
              t.nationality_id,t.ethnicity_id,t.religion_id,t.blood_type,
              t.position_number,t.personnel_type,t.academic_standing,
              DATE_FORMAT(t.appointed_date,'%Y-%m-%d') appointed_date,
              DATE_FORMAT(t.school_start_date,'%Y-%m-%d') school_start_date,
              DATE_FORMAT(t.current_position_appointed_date,'%Y-%m-%d') current_position_appointed_date,
              t.salary,t.teacher_license_no,
              DATE_FORMAT(t.teacher_license_expires_on,'%Y-%m-%d') teacher_license_expires_on,
              t.education_level,t.highest_qualification,t.major,t.minor,t.institution_name,
              DATE_FORMAT(t.education_graduation_date,'%Y-%m-%d') education_graduation_date,
              t.current_address,t.house_no,t.phone_number,t.email,t.facebook_account,t.line_id,
              t.marital_status,t.spouse_name,t.spouse_occupation,t.child_count,t.father_name,t.mother_name
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       WHERE u.id=:userId AND u.deleted_at IS NULL
       FOR UPDATE`,
      { userId: user.id },
    );
    if (!rows[0]) throw new Error("USER_NOT_FOUND");
    const selfServiceValues = {
      ...newValues,
      employmentStatus: rows[0].employment_status ?? "ปฏิบัติงาน",
    };

    await connection.execute(
      `UPDATE users SET prefix=:prefix,firstname=:firstname,lastname=:lastname WHERE id=:userId`,
      { firstname, lastname, prefix, userId: user.id },
    );

    if (rows[0].teacher_id) {
      await connection.execute(
        `UPDATE teachers
         SET employee_code=:employeeCode,citizen_id=:citizenId,prefix_id=:prefixId,prefix=:prefix,
             firstname=:firstname,lastname=:lastname,position_id=:positionId,position_name=:positionName,
             primary_department_id=:primaryDepartmentId,employment_type=:employmentType,
             employment_status=:employmentStatus,hire_date=:hireDate,retire_date=:retireDate,
             nickname=:nickname,birth_date=:birthDate,gender=:gender,nationality_id=:nationalityId,
             ethnicity_id=:ethnicityId,religion_id=:religionId,blood_type=:bloodType,
             position_number=:positionNumber,personnel_type=:personnelType,academic_standing=:academicStanding,
             appointed_date=:appointedDate,school_start_date=:schoolStartDate,
             current_position_appointed_date=:currentPositionAppointedDate,salary=:salary,
             teacher_license_no=:teacherLicenseNo,teacher_license_expires_on=:teacherLicenseExpiresOn,
             education_level=:educationLevel,highest_qualification=:highestQualification,major=:major,
             minor=:minor,institution_name=:institutionName,education_graduation_date=:educationGraduationDate,
             current_address=:currentAddress,house_no=:houseNo,phone_number=:phoneNumber,email=:email,
             facebook_account=:facebookAccount,line_id=:lineId,marital_status=:maritalStatus,
             spouse_name=:spouseName,spouse_occupation=:spouseOccupation,child_count=:childCount,
             father_name=:fatherName,mother_name=:motherName
         WHERE user_id=:userId`,
        { ...selfServiceValues, userId: user.id },
      );
    } else {
      const [teacherResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO teachers
          (user_id,employee_code,citizen_id,prefix_id,prefix,firstname,lastname,position_id,position_name,
           primary_department_id,employment_type,employment_status,hire_date,retire_date,teacher_license_no,
           phone_number,email,line_id,nickname,birth_date,gender,nationality_id,ethnicity_id,religion_id,blood_type,
           position_number,personnel_type,academic_standing,appointed_date,school_start_date,
           current_position_appointed_date,salary,teacher_license_expires_on,education_level,highest_qualification,
           major,minor,institution_name,education_graduation_date,current_address,house_no,facebook_account,
           marital_status,spouse_name,spouse_occupation,child_count,father_name,mother_name)
         VALUES
          (:userId,:employeeCode,:citizenId,:prefixId,:prefix,:firstname,:lastname,:positionId,:positionName,
           :primaryDepartmentId,:employmentType,:employmentStatus,:hireDate,:retireDate,:teacherLicenseNo,
           :phoneNumber,:email,:lineId,:nickname,:birthDate,:gender,:nationalityId,:ethnicityId,:religionId,:bloodType,
           :positionNumber,:personnelType,:academicStanding,:appointedDate,:schoolStartDate,
           :currentPositionAppointedDate,:salary,:teacherLicenseExpiresOn,:educationLevel,:highestQualification,
           :major,:minor,:institutionName,:educationGraduationDate,:currentAddress,:houseNo,:facebookAccount,
           :maritalStatus,:spouseName,:spouseOccupation,:childCount,:fatherName,:motherName)`,
        { ...selfServiceValues, userId: user.id },
      );
      await connection.execute(
        `INSERT INTO staff_employment_history
          (teacher_id,old_status,new_status,position_id,department_id,effective_on,reason,actor_user_id)
         VALUES(:teacherId,NULL,:newStatus,:positionId,:departmentId,${BANGKOK_DATE_SQL},'self-service',:userId)`,
        {
          departmentId: primaryDepartmentId,
          newStatus: selfServiceValues.employmentStatus,
          positionId,
          teacherId: teacherResult.insertId,
          userId: user.id,
        },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:userId,'edit_own_staff_profile','teachers',:userId,:oldValues,:newValues,'self-service')`,
      {
        userId: user.id,
        oldValues: auditJson(rows[0]),
        newValues: auditJson(selfServiceValues),
      },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/account/profile");
  revalidatePath("/people");
  revalidatePath(`/people/staff/${user.id}`);
}

export async function updateStaffProfileDetailsAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const userId = requiredNumber(formData.get("userId"), "USER_ID");
  const teacherId = nullableNumber(formData.get("teacherId"), "TEACHER_ID");
  const username = validatedRequiredText(formData.get("username"), "USERNAME", 50).toLowerCase();
  const role = validatedRequiredText(formData.get("role"), "STAFF_ROLE", 20);
  const employeeCode = nullableText(formData.get("employeeCode"), "EMPLOYEE_CODE", 30);
  const citizenId = optionalCitizenId(formData.get("citizenId"), "STAFF_CITIZEN_ID");
  const prefixId = requiredNumber(formData.get("prefixId"), "PREFIX_ID");
  const firstname = validatedRequiredText(formData.get("firstname"), "STAFF_FIRSTNAME", 100);
  const lastname = validatedRequiredText(formData.get("lastname"), "STAFF_LASTNAME", 100);
  const nickname = nullableText(formData.get("nickname"), "STAFF_NICKNAME", 80);
  const birthDate = nullableDate(formData.get("birthDate"), "STAFF_BIRTH_DATE");
  const gender = nullableText(formData.get("gender"), "STAFF_GENDER", 1);
  const nationalityId = nullableNumber(formData.get("nationalityId"), "NATIONALITY_ID");
  const ethnicityId = nullableNumber(formData.get("ethnicityId"), "ETHNICITY_ID");
  const religionId = nullableNumber(formData.get("religionId"), "RELIGION_ID");
  const bloodType = nullableText(formData.get("bloodType"), "STAFF_BLOOD_TYPE", 5);
  const positionId = requiredNumber(formData.get("positionId"), "POSITION_ID");
  const primaryDepartmentId = nullableNumber(formData.get("primaryDepartmentId"), "DEPARTMENT_ID");
  const employmentType = nullableText(formData.get("employmentType"), "EMPLOYMENT_TYPE", 30);
  const employmentStatus = validatedRequiredText(formData.get("employmentStatus"), "EMPLOYMENT_STATUS", 40);
  const hireDate = nullableDate(formData.get("hireDate"), "STAFF_HIRE_DATE");
  const retireDate = nullableDate(formData.get("retireDate"), "STAFF_RETIRE_DATE");
  const trainingStartsOn = nullableDate(formData.get("trainingStartsOn"), "TRAINING_STARTS_ON");
  const trainingEndsOn = nullableDate(formData.get("trainingEndsOn"), "TRAINING_ENDS_ON");
  const positionNumber = nullableText(formData.get("positionNumber"), "POSITION_NUMBER", 50);
  const personnelType = nullableText(formData.get("personnelType"), "PERSONNEL_TYPE", 80);
  const academicStanding = nullableText(formData.get("academicStanding"), "ACADEMIC_STANDING", 120);
  const appointedDate = nullableDate(formData.get("appointedDate"), "APPOINTED_DATE");
  const schoolStartDate = nullableDate(formData.get("schoolStartDate"), "SCHOOL_START_DATE");
  const currentPositionAppointedDate = nullableDate(
    formData.get("currentPositionAppointedDate"),
    "CURRENT_POSITION_APPOINTED_DATE",
  );
  const salary = nullableDecimal(formData.get("salary"), "SALARY");
  const teacherLicenseNo = nullableText(formData.get("teacherLicenseNo"), "TEACHER_LICENSE_NO", 50);
  const teacherLicenseExpiresOn = nullableDate(formData.get("teacherLicenseExpiresOn"), "TEACHER_LICENSE_EXPIRES_ON");
  const educationLevel = nullableText(formData.get("educationLevel"), "EDUCATION_LEVEL", 120);
  const highestQualification = nullableText(formData.get("highestQualification"), "HIGHEST_QUALIFICATION", 150);
  const major = nullableText(formData.get("major"), "MAJOR", 150);
  const minor = nullableText(formData.get("minor"), "MINOR", 150);
  const institutionName = nullableText(formData.get("institutionName"), "INSTITUTION_NAME", 200);
  const educationGraduationDate = nullableDate(formData.get("educationGraduationDate"), "EDUCATION_GRADUATION_DATE");
  const currentAddress = nullableText(formData.get("currentAddress"), "CURRENT_ADDRESS", 2_000);
  const houseNo = nullableText(formData.get("houseNo"), "STAFF_HOUSE_NO", 50);
  const phoneNumber = optionalPhone(formData.get("phoneNumber"), "STAFF_PHONE");
  const email = optionalEmail(formData.get("email"), "STAFF_EMAIL");
  const facebookAccount = nullableText(formData.get("facebookAccount"), "FACEBOOK_ACCOUNT", 150);
  const lineId = nullableText(formData.get("lineId"), "STAFF_LINE_ID", 80);
  const maritalStatus = nullableText(formData.get("maritalStatus"), "MARITAL_STATUS", 80);
  const spouseName = nullableText(formData.get("spouseName"), "SPOUSE_NAME", 150);
  const spouseOccupation = nullableText(formData.get("spouseOccupation"), "SPOUSE_OCCUPATION", 150);
  const childCount = nullableUnsignedInteger(formData.get("childCount"), "CHILD_COUNT");
  const fatherName = nullableText(formData.get("fatherName"), "FATHER_NAME", 150);
  const motherName = nullableText(formData.get("motherName"), "MOTHER_NAME", 150);
  const reason = validatedRequiredText(formData.get("reason"), "REASON", 255);

  const roles = ["admin", "teacher", "executive", "trainee"];
  const statuses = ["ปฏิบัติงาน", "ย้ายออก", "ลาออก", "เกษียณ", "สิ้นสุดสัญญา"];
  const employmentTypes = ["civil_servant", "government_employee", "permanent_employee", "temporary_employee", "contractor", "other"];

  if (!/^[a-z0-9._-]{3,50}$/.test(username)) throw new Error("INVALID_USERNAME");
  if (!roles.includes(role)) throw new Error("INVALID_STAFF_ROLE");
  if (!statuses.includes(employmentStatus)) throw new Error("INVALID_STAFF_STATUS");
  if (employmentType && !employmentTypes.includes(employmentType)) throw new Error("INVALID_EMPLOYMENT_TYPE");
  if (gender && !["M", "F", "X"].includes(gender)) throw new Error("INVALID_STAFF_GENDER");
  if (role === "trainee" && (!trainingStartsOn || !trainingEndsOn || trainingStartsOn > trainingEndsOn)) {
    throw new Error("INVALID_TRAINING_DATES");
  }
  if (role === "trainee" && employmentType !== "temporary_employee") {
    throw new Error("TRAINEE_EMPLOYMENT_TYPE_REQUIRED");
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const prefix = await lookupName(connection, "ref_prefixes", prefixId);
    const positionName = await lookupName(connection, "staff_positions", positionId);
    const [positions] = await connection.execute<RowDataPacket[]>(
      `SELECT code FROM staff_positions WHERE id=:positionId AND is_active=TRUE LIMIT 1`,
      { positionId },
    );
    if ((role === "trainee") !== (String(positions[0]?.code ?? "") === "trainee")) {
      throw new Error("TRAINEE_POSITION_REQUIRED");
    }
    const newValues = {
      citizenId,
      academicStanding,
      appointedDate,
      birthDate,
      bloodType,
      childCount,
      currentAddress,
      currentPositionAppointedDate,
      educationGraduationDate,
      educationLevel,
      email,
      employeeCode,
      employmentStatus,
      employmentType,
      ethnicityId,
      facebookAccount,
      fatherName,
      firstname,
      hireDate,
      highestQualification,
      houseNo,
      gender,
      institutionName,
      lastname,
      lineId,
      major,
      maritalStatus,
      minor,
      motherName,
      nationalityId,
      nickname,
      phoneNumber,
      positionId,
      positionName,
      positionNumber,
      prefix,
      prefixId,
      primaryDepartmentId,
      religionId,
      retireDate,
      role,
      salary,
      schoolStartDate,
      spouseName,
      spouseOccupation,
      teacherLicenseExpiresOn,
      teacherLicenseNo,
      trainingEndsOn: role === "trainee" ? trainingEndsOn : null,
      trainingStartsOn: role === "trainee" ? trainingStartsOn : null,
      username,
      personnelType,
    };
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT u.username,u.prefix,u.firstname,u.lastname,u.role,
              t.id AS teacher_id,t.employee_code,t.citizen_id,t.prefix_id,t.position_id,
              t.position_name,t.primary_department_id,t.employment_type,t.employment_status,
              DATE_FORMAT(t.hire_date,'%Y-%m-%d') hire_date,
              DATE_FORMAT(t.retire_date,'%Y-%m-%d') retire_date,
              DATE_FORMAT(t.training_starts_on,'%Y-%m-%d') training_starts_on,
              DATE_FORMAT(t.training_ends_on,'%Y-%m-%d') training_ends_on,
              t.nickname,DATE_FORMAT(t.birth_date,'%Y-%m-%d') birth_date,t.gender,
              t.nationality_id,t.ethnicity_id,t.religion_id,t.blood_type,
              t.position_number,t.personnel_type,t.academic_standing,
              DATE_FORMAT(t.appointed_date,'%Y-%m-%d') appointed_date,
              DATE_FORMAT(t.school_start_date,'%Y-%m-%d') school_start_date,
              DATE_FORMAT(t.current_position_appointed_date,'%Y-%m-%d') current_position_appointed_date,
              t.salary,t.teacher_license_no,
              DATE_FORMAT(t.teacher_license_expires_on,'%Y-%m-%d') teacher_license_expires_on,
              t.education_level,t.highest_qualification,t.major,t.minor,t.institution_name,
              DATE_FORMAT(t.education_graduation_date,'%Y-%m-%d') education_graduation_date,
              t.current_address,t.house_no,t.phone_number,t.email,t.facebook_account,t.line_id,
              t.marital_status,t.spouse_name,t.spouse_occupation,t.child_count,t.father_name,t.mother_name
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       WHERE u.id=:userId AND u.deleted_at IS NULL
       FOR UPDATE`,
      { userId },
    );
    if (!rows[0]) throw new Error("STAFF_NOT_FOUND");
    const previousEmploymentStatus = String(rows[0].employment_status ?? "ปฏิบัติงาน");
    const sessionIncrement = String(rows[0].role) !== role
      || previousEmploymentStatus !== employmentStatus
      || String(rows[0].training_starts_on ?? "") !== String(newValues.trainingStartsOn ?? "")
      || String(rows[0].training_ends_on ?? "") !== String(newValues.trainingEndsOn ?? "")
      ? 1
      : 0;
    let resolvedTeacherId = Number(rows[0].teacher_id ?? teacherId ?? 0);

    await assertStaffAccessChangeKeepsAdmin(
      connection,
      String(rows[0].role) as StaffSystemRole,
      role as StaffSystemRole,
      previousEmploymentStatus,
      employmentStatus,
    );

    await connection.execute(
      `UPDATE users
       SET username=:username,prefix=:prefix,firstname=:firstname,lastname=:lastname,role=:role,
           session_version=session_version+:sessionIncrement
       WHERE id=:userId`,
      { firstname, lastname, prefix, role, sessionIncrement, userId, username },
    );

    if (teacherId || rows[0].teacher_id) {
      await connection.execute(
        `UPDATE teachers
         SET employee_code=:employeeCode,citizen_id=:citizenId,prefix_id=:prefixId,prefix=:prefix,
             firstname=:firstname,lastname=:lastname,position_id=:positionId,position_name=:positionName,
             primary_department_id=:primaryDepartmentId,employment_type=:employmentType,
             employment_status=:employmentStatus,hire_date=:hireDate,retire_date=:retireDate,
             training_starts_on=:trainingStartsOn,training_ends_on=:trainingEndsOn,
             nickname=:nickname,birth_date=:birthDate,gender=:gender,nationality_id=:nationalityId,
             ethnicity_id=:ethnicityId,religion_id=:religionId,blood_type=:bloodType,
             position_number=:positionNumber,personnel_type=:personnelType,academic_standing=:academicStanding,
             appointed_date=:appointedDate,school_start_date=:schoolStartDate,
             current_position_appointed_date=:currentPositionAppointedDate,salary=:salary,
             teacher_license_no=:teacherLicenseNo,teacher_license_expires_on=:teacherLicenseExpiresOn,
             education_level=:educationLevel,highest_qualification=:highestQualification,major=:major,
             minor=:minor,institution_name=:institutionName,education_graduation_date=:educationGraduationDate,
             current_address=:currentAddress,house_no=:houseNo,phone_number=:phoneNumber,email=:email,
             facebook_account=:facebookAccount,line_id=:lineId,marital_status=:maritalStatus,
             spouse_name=:spouseName,spouse_occupation=:spouseOccupation,child_count=:childCount,
             father_name=:fatherName,mother_name=:motherName
         WHERE user_id=:userId`,
        {
          academicStanding,
          appointedDate,
          birthDate,
          bloodType,
          childCount,
          citizenId,
          currentAddress,
          currentPositionAppointedDate,
          educationGraduationDate,
          educationLevel,
          email,
          employeeCode,
          employmentStatus,
          employmentType,
          ethnicityId,
          facebookAccount,
          fatherName,
          firstname,
          gender,
          hireDate,
          highestQualification,
          houseNo,
          institutionName,
          lastname,
          lineId,
          major,
          maritalStatus,
          minor,
          motherName,
          nationalityId,
          nickname,
          phoneNumber,
          positionId,
          positionName,
          positionNumber,
          prefix,
          prefixId,
          primaryDepartmentId,
          religionId,
          retireDate,
          salary,
          schoolStartDate,
          spouseName,
          spouseOccupation,
          teacherLicenseExpiresOn,
          teacherLicenseNo,
          trainingEndsOn: newValues.trainingEndsOn,
          trainingStartsOn: newValues.trainingStartsOn,
          userId,
          personnelType,
        },
      );
    } else {
      const [teacherResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO teachers
          (user_id,employee_code,citizen_id,prefix_id,prefix,firstname,lastname,position_id,position_name,
           primary_department_id,employment_type,employment_status,hire_date,retire_date,training_starts_on,training_ends_on,teacher_license_no,
           phone_number,email,line_id,nickname,birth_date,gender,nationality_id,ethnicity_id,religion_id,blood_type,
           position_number,personnel_type,academic_standing,appointed_date,school_start_date,
           current_position_appointed_date,salary,teacher_license_expires_on,education_level,highest_qualification,
           major,minor,institution_name,education_graduation_date,current_address,house_no,facebook_account,
           marital_status,spouse_name,spouse_occupation,child_count,father_name,mother_name)
         VALUES
          (:userId,:employeeCode,:citizenId,:prefixId,:prefix,:firstname,:lastname,:positionId,:positionName,
           :primaryDepartmentId,:employmentType,:employmentStatus,:hireDate,:retireDate,:trainingStartsOn,:trainingEndsOn,:teacherLicenseNo,
           :phoneNumber,:email,:lineId,:nickname,:birthDate,:gender,:nationalityId,:ethnicityId,:religionId,:bloodType,
           :positionNumber,:personnelType,:academicStanding,:appointedDate,:schoolStartDate,
           :currentPositionAppointedDate,:salary,:teacherLicenseExpiresOn,:educationLevel,:highestQualification,
           :major,:minor,:institutionName,:educationGraduationDate,:currentAddress,:houseNo,:facebookAccount,
           :maritalStatus,:spouseName,:spouseOccupation,:childCount,:fatherName,:motherName)`,
        {
          academicStanding,
          appointedDate,
          birthDate,
          bloodType,
          childCount,
          citizenId,
          currentAddress,
          currentPositionAppointedDate,
          educationGraduationDate,
          educationLevel,
          email,
          employeeCode,
          employmentStatus,
          employmentType,
          ethnicityId,
          facebookAccount,
          fatherName,
          firstname,
          gender,
          hireDate,
          highestQualification,
          houseNo,
          institutionName,
          lastname,
          lineId,
          major,
          maritalStatus,
          minor,
          motherName,
          nationalityId,
          nickname,
          phoneNumber,
          positionId,
          positionName,
          positionNumber,
          prefix,
          prefixId,
          primaryDepartmentId,
          religionId,
          retireDate,
          salary,
          schoolStartDate,
          spouseName,
          spouseOccupation,
          teacherLicenseExpiresOn,
          teacherLicenseNo,
          trainingEndsOn: newValues.trainingEndsOn,
          trainingStartsOn: newValues.trainingStartsOn,
          userId,
          personnelType,
        },
      );
      resolvedTeacherId = teacherResult.insertId;
    }

    if (!resolvedTeacherId) throw new Error("TEACHER_NOT_FOUND");
    if (!rows[0].teacher_id || previousEmploymentStatus !== employmentStatus) {
      await connection.execute(
        `INSERT INTO staff_employment_history
          (teacher_id,old_status,new_status,position_id,department_id,effective_on,reason,actor_user_id)
         VALUES(:teacherId,:oldStatus,:newStatus,:positionId,:departmentId,${BANGKOK_DATE_SQL},:reason,:adminId)`,
        {
          adminId: admin.id,
          departmentId: primaryDepartmentId,
          newStatus: employmentStatus,
          oldStatus: rows[0].teacher_id ? previousEmploymentStatus : null,
          positionId,
          reason,
          teacherId: resolvedTeacherId,
        },
      );
    }

    if (employmentStatus !== "ปฏิบัติงาน" || role === "trainee") {
      await connection.execute(
        `DELETE ca FROM classroom_advisors ca
         INNER JOIN classrooms c ON c.id=ca.classroom_id
         INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
         WHERE ca.teacher_user_id=:userId`,
        { userId },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'edit_staff_profile_details','teachers',:userId,:oldValues,:newValues,:reason)`,
      { adminId: admin.id, userId, oldValues: auditJson(rows[0]), newValues: auditJson(newValues), reason },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath("/people");
  revalidatePath(`/people/staff/${userId}`);
  revalidatePath("/reports/staff");
  revalidatePath(`/reports/staff/people/${userId}`);
}
