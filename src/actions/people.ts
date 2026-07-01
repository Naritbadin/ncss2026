"use server";

import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";

import type { ActionResult } from "@/actions/attendance";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { normalizeDateInput } from "@/lib/school-time";

function text(value: FormDataEntryValue | null) {
  return String(value ?? "").trim();
}

function nullableText(value: FormDataEntryValue | null) {
  const result = text(value);
  return result || null;
}

function nullableNumber(value: FormDataEntryValue | null) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function nullableUnsignedInteger(value: FormDataEntryValue | null) {
  const result = text(value);
  if (!result) return null;
  const number = Number(result);
  return Number.isInteger(number) && number >= 0 ? number : null;
}

function nullableDecimal(value: FormDataEntryValue | null) {
  const result = text(value);
  if (!result) return null;
  const number = Number(result);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function requiredNumber(value: FormDataEntryValue | null) {
  const number = nullableNumber(value);
  if (!number) throw new Error("REQUIRED_NUMBER");
  return number;
}

function nullableDate(value: FormDataEntryValue | null) {
  const result = text(value);
  return normalizeDateInput(result);
}

async function lookupName(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  table: "ref_prefixes" | "staff_positions",
  id: number,
) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT name_th FROM ${table} WHERE id=:id AND is_active=TRUE LIMIT 1`,
    { id },
  );
  const name = rows[0]?.name_th ? String(rows[0].name_th) : "";
  if (!name) throw new Error("MASTER_DATA_NOT_FOUND");
  return name;
}

function legacyStudentStatus(statusCode: string | null) {
  if (statusCode === "graduated") return "จบการศึกษา";
  if (statusCode && statusCode !== "studying") return "จำหน่าย";
  return "กำลังศึกษา";
}

function splitThaiFullname(fullname: string) {
  const parts = fullname.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { firstname: fullname.trim(), lastname: "" };
  return { firstname: parts.slice(0, -1).join(" "), lastname: parts.at(-1) ?? "" };
}

async function upsertStudentAddress(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  formData: FormData,
  studentId: number,
  addressType: "ตามทะเบียนบ้าน" | "ปัจจุบัน",
  prefix: "registered" | "current",
) {
  const data = {
    addressType,
    districtId: nullableNumber(formData.get(`${prefix}DistrictId`)),
    distanceToSchoolKm: nullableDecimal(formData.get(`${prefix}DistanceToSchoolKm`)),
    houseNo: nullableText(formData.get(`${prefix}HouseNo`)),
    houseRegistrationCode: nullableText(formData.get(`${prefix}HouseRegistrationCode`)),
    latitude: nullableDecimal(formData.get(`${prefix}Latitude`)),
    longitude: nullableDecimal(formData.get(`${prefix}Longitude`)),
    moo: nullableText(formData.get(`${prefix}Moo`)),
    phoneNumber: nullableText(formData.get(`${prefix}PhoneNumber`)),
    provinceId: nullableNumber(formData.get(`${prefix}ProvinceId`)),
    road: nullableText(formData.get(`${prefix}Road`)),
    soi: nullableText(formData.get(`${prefix}Soi`)),
    subdistrictId: nullableNumber(formData.get(`${prefix}SubdistrictId`)),
    travelCostBaht: nullableDecimal(formData.get(`${prefix}TravelCostBaht`)),
    travelMethod: nullableText(formData.get(`${prefix}TravelMethod`)),
    travelTimeMinutes: nullableUnsignedInteger(formData.get(`${prefix}TravelTimeMinutes`)),
    zipcode: nullableText(formData.get(`${prefix}Zipcode`)),
  };

  const hasAddress = Object.entries(data).some(([key, value]) => key !== "addressType" && value !== null);
  if (!hasAddress) {
    await connection.execute(
      `DELETE FROM student_addresses WHERE student_id=:studentId AND address_type=:addressType`,
      { addressType, studentId },
    );
    return null;
  }

  await connection.execute(
    `INSERT INTO student_addresses
       (student_id,address_type,house_registration_code,house_no,moo,soi,road,subdistrict_id,district_id,
        province_id,zipcode,distance_to_school_km,travel_method,latitude,longitude,phone_number,
        travel_time_minutes,travel_cost_baht)
     VALUES
       (:studentId,:addressType,:houseRegistrationCode,:houseNo,:moo,:soi,:road,:subdistrictId,:districtId,
        :provinceId,:zipcode,:distanceToSchoolKm,:travelMethod,:latitude,:longitude,:phoneNumber,
        :travelTimeMinutes,:travelCostBaht)
     ON DUPLICATE KEY UPDATE
       house_registration_code=VALUES(house_registration_code),
       house_no=VALUES(house_no),
       moo=VALUES(moo),
       soi=VALUES(soi),
       road=VALUES(road),
       subdistrict_id=VALUES(subdistrict_id),
       district_id=VALUES(district_id),
       province_id=VALUES(province_id),
       zipcode=VALUES(zipcode),
       distance_to_school_km=VALUES(distance_to_school_km),
       travel_method=VALUES(travel_method),
       latitude=VALUES(latitude),
       longitude=VALUES(longitude),
       phone_number=VALUES(phone_number),
       travel_time_minutes=VALUES(travel_time_minutes),
       travel_cost_baht=VALUES(travel_cost_baht)`,
    { ...data, studentId },
  );
  return data;
}

async function upsertStudentParent(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  formData: FormData,
  studentId: number,
  prefix: "father" | "mother" | "guardian",
  relationshipType: "บิดา" | "มารดา" | "ผู้ปกครอง",
) {
  const fullname = text(formData.get(`${prefix}Name`));
  const citizenId = nullableText(formData.get(`${prefix}CitizenId`));
  const monthlyIncome = nullableDecimal(formData.get(`${prefix}MonthlyIncome`));
  const occupation = nullableText(formData.get(`${prefix}Occupation`));
  const phoneNumber = nullableText(formData.get(`${prefix}PhoneNumber`));
  const relationshipCode = prefix;
  const hasParent = Boolean(fullname || citizenId || monthlyIncome !== null || occupation || phoneNumber);

  if (!hasParent) {
    await connection.execute(
      `DELETE FROM student_parent_mappings
       WHERE student_id=:studentId AND (relationship_code=:relationshipCode OR relationship_type=:relationshipType)`,
      { relationshipCode, relationshipType, studentId },
    );
    return null;
  }

  const [existingMappings] = await connection.execute<RowDataPacket[]>(
    `SELECT parent_id FROM student_parent_mappings
     WHERE student_id=:studentId AND (relationship_code=:relationshipCode OR relationship_type=:relationshipType)
     LIMIT 1`,
    { relationshipCode, relationshipType, studentId },
  );
  const existingParentId = Number(existingMappings[0]?.parent_id ?? 0) || null;
  const nameParts = splitThaiFullname(fullname);
  const parentValues = {
    citizenId,
    firstname: nameParts.firstname || "-",
    lastname: nameParts.lastname,
    monthlyIncome,
    occupation,
    phoneNumber,
  };

  let parentId = existingParentId;
  if (parentId) {
    await connection.execute(
      `UPDATE parents
       SET citizen_id=:citizenId,firstname=:firstname,lastname=:lastname,
           occupation=:occupation,monthly_income=:monthlyIncome,phone_number=:phoneNumber
       WHERE id=:parentId`,
      { ...parentValues, parentId },
    );
  } else {
    const [result] = await connection.execute(
      `INSERT INTO parents(citizen_id,firstname,lastname,occupation,monthly_income,phone_number)
       VALUES(:citizenId,:firstname,:lastname,:occupation,:monthlyIncome,:phoneNumber)`,
      parentValues,
    );
    parentId = Number((result as { insertId?: number }).insertId);
  }

  await connection.execute(
    `INSERT INTO student_parent_mappings(student_id,parent_id,relationship_type,relationship_code,is_primary_custodian)
     VALUES(:studentId,:parentId,:relationshipType,:relationshipCode,:isPrimaryCustodian)
     ON DUPLICATE KEY UPDATE
       parent_id=VALUES(parent_id),
       relationship_code=VALUES(relationship_code),
       is_primary_custodian=VALUES(is_primary_custodian)`,
    {
      isPrimaryCustodian: prefix === "guardian",
      parentId,
      relationshipCode,
      relationshipType,
      studentId,
    },
  );

  return { parentId, relationshipCode, relationshipType, ...parentValues };
}

function peopleErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const messages: Record<string, string> = {
    ACTIVE_YEAR_REQUIRED: "ยังไม่มีปีการศึกษาที่ใช้งานอยู่ กรุณาตั้งค่าปีการศึกษาก่อน",
    CLASSROOM_NOT_FOUND: "ไม่พบห้องเรียนที่เลือกในปีการศึกษาปัจจุบัน",
    CLASSROOM_REQUIRED_FOR_STUDENT_NUMBER: "หากระบุเลขที่ ต้องเลือกห้องเรียนด้วย",
    DUPLICATE_STUDENT_NUMBER: "เลขที่นี้มีนักเรียนคนอื่นใช้แล้ว กรุณาตรวจสอบก่อนบันทึก",
    INACTIVE_STUDENT_CLASSROOM_DENIED: "นักเรียนที่ไม่ได้กำลังศึกษาไม่สามารถกำหนดห้องหรือเลขที่ได้",
    INVALID_ADVISOR_ASSIGNMENT: "กรุณาระบุครูและเหตุผลในการเปลี่ยนที่ปรึกษา",
    INVALID_OWN_PROFILE: "กรุณากรอกชื่อและนามสกุลให้ครบถ้วน",
    INVALID_STAFF_PROFILE_DETAILS: "ข้อมูลบุคลากรไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    INVALID_STAFF_ROLE: "สิทธิ์ผู้ใช้ไม่ถูกต้อง",
    INVALID_STAFF_STATUS: "สถานะบุคลากรไม่ถูกต้อง",
    INVALID_STUDENT_ENROLLMENT: "ข้อมูลการจัดห้องนักเรียนไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    INVALID_STUDENT_GENDER: "เพศที่เลือกไม่ถูกต้อง",
    INVALID_STUDENT_PROFILE: "ข้อมูลนักเรียนไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    INVALID_STUDENT_PROFILE_DETAILS: "ข้อมูลนักเรียนไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    INVALID_TEACHER_PROFILE: "ข้อมูลบุคลากรไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    MASTER_DATA_NOT_FOUND: "ไม่พบข้อมูลหลักที่เลือก กรุณาตรวจสอบข้อมูลหลัก",
    REQUIRED_NUMBER: "กรุณาเลือกข้อมูลจากรายการให้ถูกต้อง",
    STAFF_NOT_FOUND: "ไม่พบข้อมูลบุคลากรที่ต้องการแก้ไข",
    STUDENT_NOT_FOUND: "ไม่พบข้อมูลนักเรียนที่ต้องการแก้ไข",
    STUDENT_NUMBER_REQUIRED: "กรุณาระบุเลขที่นักเรียนเมื่อเลือกห้องเรียน",
    TEACHER_NOT_FOUND: "ไม่พบข้อมูลบุคลากรที่ต้องการแก้ไข",
    USER_NOT_FOUND: "ไม่พบบัญชีผู้ใช้",
  };

  return messages[message] ?? "บันทึกข้อมูลไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง";
}

export async function updateStudentProfileAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = Number(formData.get("studentId"));
  const studentCode = String(formData.get("studentCode") ?? "").trim();
  const prefix = String(formData.get("prefix") ?? "").trim();
  const firstname = String(formData.get("firstname") ?? "").trim();
  const lastname = String(formData.get("lastname") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!id || !studentCode || !prefix || !firstname || !lastname || !reason) throw new Error("INVALID_STUDENT_PROFILE");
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
  const id = Number(formData.get("studentId"));
  const studentCode = text(formData.get("studentCode"));
  const citizenId = nullableText(formData.get("citizenId"));
  const prefixId = requiredNumber(formData.get("prefixId"));
  const firstname = text(formData.get("firstname"));
  const lastname = text(formData.get("lastname"));
  const nickname = nullableText(formData.get("nickname"));
  const prefixEn = nullableText(formData.get("prefixEn"));
  const firstnameEn = nullableText(formData.get("firstnameEn"));
  const lastnameEn = nullableText(formData.get("lastnameEn"));
  const gender = nullableText(formData.get("gender"));
  const birthDate = nullableDate(formData.get("birthDate"));
  const bloodType = nullableText(formData.get("bloodType"));
  const ethnicityId = nullableNumber(formData.get("ethnicityId"));
  const nationalityId = nullableNumber(formData.get("nationalityId"));
  const religionId = nullableNumber(formData.get("religionId"));
  const currentStatusCode = nullableText(formData.get("currentStatusCode")) ?? "studying";
  const admissionDate = nullableDate(formData.get("admissionDate"));
  const admissionAcademicYearId = nullableNumber(formData.get("admissionAcademicYearId"));
  const previousSchoolName = nullableText(formData.get("previousSchoolName"));
  const graduationDate = nullableDate(formData.get("graduationDate"));
  const exitReason = nullableText(formData.get("exitReason"));
  const primaryPhoneNumber = nullableText(formData.get("primaryPhoneNumber"));
  const email = nullableText(formData.get("email"));
  const lineId = nullableText(formData.get("lineId"));
  const talent = nullableText(formData.get("talent"));
  const olderBrotherCount = nullableUnsignedInteger(formData.get("olderBrotherCount"));
  const youngerBrotherCount = nullableUnsignedInteger(formData.get("youngerBrotherCount"));
  const olderSisterCount = nullableUnsignedInteger(formData.get("olderSisterCount"));
  const youngerSisterCount = nullableUnsignedInteger(formData.get("youngerSisterCount"));
  const siblingsStudyingCount = nullableUnsignedInteger(formData.get("siblingsStudyingCount"));
  const siblingOrder = nullableUnsignedInteger(formData.get("siblingOrder"));
  const familyMonthlyIncome = nullableDecimal(formData.get("familyMonthlyIncome"));
  const parentsMaritalStatus = nullableText(formData.get("parentsMaritalStatus"));
  const weightKg = nullableDecimal(formData.get("weightKg"));
  const heightCm = nullableDecimal(formData.get("heightCm"));
  const reason = text(formData.get("reason"));

  if (!id || !studentCode || !firstname || !lastname || !reason) {
    throw new Error("INVALID_STUDENT_PROFILE_DETAILS");
  }
  if (gender && !["M", "F"].includes(gender)) throw new Error("INVALID_STUDENT_GENDER");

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
              siblings_studying_count,sibling_order,family_monthly_income,parents_marital_status
       FROM students
       WHERE id=:id AND deleted_at IS NULL
       FOR UPDATE`,
      { id },
    );
    if (!rows[0]) throw new Error("STUDENT_NOT_FOUND");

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
           family_monthly_income=:familyMonthlyIncome,parents_marital_status=:parentsMaritalStatus
       WHERE id=:id`,
      {
        admissionAcademicYearId,
        admissionDate,
        birthDate,
        bloodType,
        citizenId,
        currentStatusCode,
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
         VALUES(:id,:academicYearId,:termId,:weightKg,:heightCm,CURDATE())
         ON DUPLICATE KEY UPDATE weight_kg=VALUES(weight_kg),height_cm=VALUES(height_cm),recorded_at=VALUES(recorded_at)`,
        { academicYearId: activeTerms[0].academic_year_id, heightCm, id, termId: activeTerms[0].term_id, weightKg },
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
        oldValues: JSON.stringify(rows[0]),
        newValues: JSON.stringify({ ...newValues, currentAddress, father, guardian, mother, registeredAddress }),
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
  const userId = Number(formData.get("userId"));
  const prefix = String(formData.get("prefix") ?? "").trim();
  const firstname = String(formData.get("firstname") ?? "").trim();
  const lastname = String(formData.get("lastname") ?? "").trim();
  const positionName = String(formData.get("positionName") ?? "").trim() || null;
  const phoneNumber = String(formData.get("phoneNumber") ?? "").trim() || null;
  const reason = String(formData.get("reason") ?? "").trim();
  if (!userId || !firstname || !lastname || !reason) throw new Error("INVALID_TEACHER_PROFILE");
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(`SELECT u.prefix,u.firstname,u.lastname,t.position_name,t.phone_number FROM users u LEFT JOIN teachers t ON t.user_id=u.id WHERE u.id=:userId FOR UPDATE`,{userId});
    if (!rows[0]) throw new Error("TEACHER_NOT_FOUND");
    await connection.execute(`UPDATE users SET prefix=:prefix,firstname=:firstname,lastname=:lastname WHERE id=:userId`,{prefix,firstname,lastname,userId});
    await connection.execute(`UPDATE teachers SET prefix=:prefix,firstname=:firstname,lastname=:lastname,position_name=:positionName,phone_number=:phoneNumber WHERE user_id=:userId`,{prefix,firstname,lastname,positionName,phoneNumber,userId});
    await connection.execute(`INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason) VALUES(:adminId,'edit_teacher_profile','users',:userId,JSON_OBJECT('prefix',:oldPrefix,'firstname',:oldFirstname,'lastname',:oldLastname,'position_name',:oldPosition,'phone_number',:oldPhone),JSON_OBJECT('prefix',:prefix,'firstname',:firstname,'lastname',:lastname,'position_name',:positionName,'phone_number',:phoneNumber),:reason)`,{adminId:admin.id,userId,oldPrefix:rows[0].prefix,oldFirstname:rows[0].firstname,oldLastname:rows[0].lastname,oldPosition:rows[0].position_name,oldPhone:rows[0].phone_number,prefix,firstname,lastname,positionName,phoneNumber,reason});
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
  revalidatePath("/admin/people"); revalidatePath("/reports/staff"); revalidatePath(`/reports/staff/people/${userId}`);
}

export async function updateOwnStaffProfile(formData: FormData) {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const employeeCode = nullableText(formData.get("employeeCode"));
  const citizenId = nullableText(formData.get("citizenId"));
  const prefixId = requiredNumber(formData.get("prefixId"));
  const firstname = text(formData.get("firstname"));
  const lastname = text(formData.get("lastname"));
  const nickname = nullableText(formData.get("nickname"));
  const birthDate = nullableDate(formData.get("birthDate"));
  const gender = nullableText(formData.get("gender"));
  const nationalityId = nullableNumber(formData.get("nationalityId"));
  const ethnicityId = nullableNumber(formData.get("ethnicityId"));
  const religionId = nullableNumber(formData.get("religionId"));
  const bloodType = nullableText(formData.get("bloodType"));
  const positionId = nullableNumber(formData.get("positionId"));
  const primaryDepartmentId = nullableNumber(formData.get("primaryDepartmentId"));
  const employmentType = nullableText(formData.get("employmentType"));
  const employmentStatus = nullableText(formData.get("employmentStatus")) ?? "ปฏิบัติงาน";
  const hireDate = nullableDate(formData.get("hireDate"));
  const retireDate = nullableDate(formData.get("retireDate"));
  const positionNumber = nullableText(formData.get("positionNumber"));
  const personnelType = nullableText(formData.get("personnelType"));
  const academicStanding = nullableText(formData.get("academicStanding"));
  const appointedDate = nullableDate(formData.get("appointedDate"));
  const schoolStartDate = nullableDate(formData.get("schoolStartDate"));
  const currentPositionAppointedDate = nullableDate(formData.get("currentPositionAppointedDate"));
  const salary = nullableDecimal(formData.get("salary"));
  const teacherLicenseNo = nullableText(formData.get("teacherLicenseNo"));
  const teacherLicenseExpiresOn = nullableDate(formData.get("teacherLicenseExpiresOn"));
  const educationLevel = nullableText(formData.get("educationLevel"));
  const highestQualification = nullableText(formData.get("highestQualification"));
  const major = nullableText(formData.get("major"));
  const minor = nullableText(formData.get("minor"));
  const institutionName = nullableText(formData.get("institutionName"));
  const educationGraduationDate = nullableDate(formData.get("educationGraduationDate"));
  const currentAddress = nullableText(formData.get("currentAddress"));
  const houseNo = nullableText(formData.get("houseNo"));
  const phoneNumber = nullableText(formData.get("phoneNumber"));
  const email = nullableText(formData.get("email"));
  const facebookAccount = nullableText(formData.get("facebookAccount"));
  const lineId = nullableText(formData.get("lineId"));
  const maritalStatus = nullableText(formData.get("maritalStatus"));
  const spouseName = nullableText(formData.get("spouseName"));
  const spouseOccupation = nullableText(formData.get("spouseOccupation"));
  const childCount = nullableUnsignedInteger(formData.get("childCount"));
  const fatherName = nullableText(formData.get("fatherName"));
  const motherName = nullableText(formData.get("motherName"));

  const statuses = ["ปฏิบัติงาน", "ย้ายออก", "ลาออก", "เกษียณ", "สิ้นสุดสัญญา"];
  const employmentTypes = ["civil_servant", "government_employee", "permanent_employee", "temporary_employee", "contractor", "other"];

  if (!firstname || !lastname) throw new Error("INVALID_OWN_PROFILE");
  if (!statuses.includes(employmentStatus)) throw new Error("INVALID_OWN_STAFF_STATUS");
  if (employmentType && !employmentTypes.includes(employmentType)) throw new Error("INVALID_OWN_EMPLOYMENT_TYPE");
  if (gender && !["M", "F", "X"].includes(gender)) throw new Error("INVALID_OWN_STAFF_GENDER");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const prefix = await lookupName(connection, "ref_prefixes", prefixId);
    const positionName = positionId ? await lookupName(connection, "staff_positions", positionId) : null;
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
        { ...newValues, userId: user.id },
      );
    } else {
      await connection.execute(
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
        { ...newValues, userId: user.id },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:userId,'edit_own_staff_profile','teachers',:userId,:oldValues,:newValues,'self-service')`,
      {
        userId: user.id,
        oldValues: JSON.stringify(rows[0]),
        newValues: JSON.stringify(newValues),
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
  const userId = Number(formData.get("userId"));
  const teacherId = nullableNumber(formData.get("teacherId"));
  const username = text(formData.get("username"));
  const role = text(formData.get("role"));
  const employeeCode = nullableText(formData.get("employeeCode"));
  const citizenId = nullableText(formData.get("citizenId"));
  const prefixId = requiredNumber(formData.get("prefixId"));
  const firstname = text(formData.get("firstname"));
  const lastname = text(formData.get("lastname"));
  const nickname = nullableText(formData.get("nickname"));
  const birthDate = nullableDate(formData.get("birthDate"));
  const gender = nullableText(formData.get("gender"));
  const nationalityId = nullableNumber(formData.get("nationalityId"));
  const ethnicityId = nullableNumber(formData.get("ethnicityId"));
  const religionId = nullableNumber(formData.get("religionId"));
  const bloodType = nullableText(formData.get("bloodType"));
  const positionId = requiredNumber(formData.get("positionId"));
  const primaryDepartmentId = nullableNumber(formData.get("primaryDepartmentId"));
  const employmentType = nullableText(formData.get("employmentType"));
  const employmentStatus = text(formData.get("employmentStatus"));
  const hireDate = nullableDate(formData.get("hireDate"));
  const retireDate = nullableDate(formData.get("retireDate"));
  const positionNumber = nullableText(formData.get("positionNumber"));
  const personnelType = nullableText(formData.get("personnelType"));
  const academicStanding = nullableText(formData.get("academicStanding"));
  const appointedDate = nullableDate(formData.get("appointedDate"));
  const schoolStartDate = nullableDate(formData.get("schoolStartDate"));
  const currentPositionAppointedDate = nullableDate(formData.get("currentPositionAppointedDate"));
  const salary = nullableDecimal(formData.get("salary"));
  const teacherLicenseNo = nullableText(formData.get("teacherLicenseNo"));
  const teacherLicenseExpiresOn = nullableDate(formData.get("teacherLicenseExpiresOn"));
  const educationLevel = nullableText(formData.get("educationLevel"));
  const highestQualification = nullableText(formData.get("highestQualification"));
  const major = nullableText(formData.get("major"));
  const minor = nullableText(formData.get("minor"));
  const institutionName = nullableText(formData.get("institutionName"));
  const educationGraduationDate = nullableDate(formData.get("educationGraduationDate"));
  const currentAddress = nullableText(formData.get("currentAddress"));
  const houseNo = nullableText(formData.get("houseNo"));
  const phoneNumber = nullableText(formData.get("phoneNumber"));
  const email = nullableText(formData.get("email"));
  const facebookAccount = nullableText(formData.get("facebookAccount"));
  const lineId = nullableText(formData.get("lineId"));
  const maritalStatus = nullableText(formData.get("maritalStatus"));
  const spouseName = nullableText(formData.get("spouseName"));
  const spouseOccupation = nullableText(formData.get("spouseOccupation"));
  const childCount = nullableUnsignedInteger(formData.get("childCount"));
  const fatherName = nullableText(formData.get("fatherName"));
  const motherName = nullableText(formData.get("motherName"));
  const reason = text(formData.get("reason"));

  const roles = ["admin", "teacher", "executive"];
  const statuses = ["ปฏิบัติงาน", "ย้ายออก", "ลาออก", "เกษียณ", "สิ้นสุดสัญญา"];
  const employmentTypes = ["civil_servant", "government_employee", "permanent_employee", "temporary_employee", "contractor", "other"];

  if (!userId || !username || !firstname || !lastname || !reason) {
    throw new Error("INVALID_STAFF_PROFILE_DETAILS");
  }
  if (!roles.includes(role)) throw new Error("INVALID_STAFF_ROLE");
  if (!statuses.includes(employmentStatus)) throw new Error("INVALID_STAFF_STATUS");
  if (employmentType && !employmentTypes.includes(employmentType)) throw new Error("INVALID_EMPLOYMENT_TYPE");
  if (gender && !["M", "F", "X"].includes(gender)) throw new Error("INVALID_STAFF_GENDER");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const prefix = await lookupName(connection, "ref_prefixes", prefixId);
    const positionName = await lookupName(connection, "staff_positions", positionId);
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
      username,
      personnelType,
    };
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT u.username,u.prefix,u.firstname,u.lastname,u.role,
              t.id AS teacher_id,t.employee_code,t.citizen_id,t.prefix_id,t.position_id,
              t.position_name,t.primary_department_id,t.employment_type,t.employment_status,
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
      { userId },
    );
    if (!rows[0]) throw new Error("STAFF_NOT_FOUND");

    await connection.execute(
      `UPDATE users
       SET username=:username,prefix=:prefix,firstname=:firstname,lastname=:lastname,role=:role
       WHERE id=:userId`,
      { firstname, lastname, prefix, role, userId, username },
    );

    if (teacherId || rows[0].teacher_id) {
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
          userId,
          personnelType,
        },
      );
    } else {
      await connection.execute(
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
          userId,
          personnelType,
        },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'edit_staff_profile_details','teachers',:userId,:oldValues,:newValues,:reason)`,
      { adminId: admin.id, userId, oldValues: JSON.stringify(rows[0]), newValues: JSON.stringify(newValues), reason },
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

export async function updateAdvisorAssignmentAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const teacherUserId = Number(formData.get("teacherUserId"));
  const classroomId = nullableNumber(formData.get("classroomId"));
  const reason = text(formData.get("reason"));

  if (!teacherUserId || !reason) throw new Error("INVALID_ADVISOR_ASSIGNMENT");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [activeYears] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1`,
    );
    const activeYearId = Number(activeYears[0]?.id);
    if (!activeYearId) throw new Error("ACTIVE_YEAR_REQUIRED");

    const [teachers] = await connection.execute<RowDataPacket[]>(
      `SELECT u.id,u.firstname,u.lastname,COALESCE(t.employment_status,'ปฏิบัติงาน') employment_status
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       WHERE u.id=:teacherUserId AND u.role IN ('teacher','admin','executive') AND u.deleted_at IS NULL
       FOR UPDATE`,
      { teacherUserId },
    );
    if (!teachers[0]) throw new Error("STAFF_NOT_FOUND");

    if (classroomId) {
      const [classrooms] = await connection.execute<RowDataPacket[]>(
        `SELECT id FROM classrooms WHERE id=:classroomId AND academic_year_id=:activeYearId LIMIT 1`,
        { activeYearId, classroomId },
      );
      if (!classrooms[0]) throw new Error("CLASSROOM_NOT_FOUND");
    }

    const [oldAssignments] = await connection.execute<RowDataPacket[]>(
      `SELECT ca.classroom_id,c.name classroom_name
       FROM classroom_advisors ca
       INNER JOIN classrooms c ON c.id=ca.classroom_id
       WHERE ca.teacher_user_id=:teacherUserId AND c.academic_year_id=:activeYearId`,
      { activeYearId, teacherUserId },
    );

    await connection.execute(
      `DELETE ca FROM classroom_advisors ca
       INNER JOIN classrooms c ON c.id=ca.classroom_id
       WHERE ca.teacher_user_id=:teacherUserId AND c.academic_year_id=:activeYearId`,
      { activeYearId, teacherUserId },
    );

    if (classroomId) {
      await connection.execute(
        `DELETE FROM classroom_advisors WHERE classroom_id=:classroomId AND is_primary=TRUE`,
        { classroomId },
      );
      await connection.execute(
        `INSERT INTO classroom_advisors(classroom_id,teacher_user_id,is_primary)
         VALUES(:classroomId,:teacherUserId,TRUE)`,
        { classroomId, teacherUserId },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'update_advisor_assignment','classroom_advisors',:teacherUserId,:oldValues,:newValues,:reason)`,
      {
        adminId: admin.id,
        teacherUserId,
        oldValues: JSON.stringify(oldAssignments),
        newValues: JSON.stringify({ activeYearId, classroomId }),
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
  revalidatePath(`/people/staff/${teacherUserId}`);
  revalidatePath("/admin/people");
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
}

export async function updateStudentEnrollmentAdmin(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const studentId = Number(formData.get("studentId"));
  const classroomId = nullableNumber(formData.get("classroomId"));
  const studentNumber = nullableNumber(formData.get("studentNumber"));
  const reason = text(formData.get("reason"));

  if (!studentId || !reason) throw new Error("INVALID_STUDENT_ENROLLMENT");
  if (classroomId && !studentNumber) throw new Error("STUDENT_NUMBER_REQUIRED");
  if (!classroomId && studentNumber) throw new Error("CLASSROOM_REQUIRED_FOR_STUDENT_NUMBER");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [activeYears] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1`,
    );
    const activeYearId = Number(activeYears[0]?.id);
    if (!activeYearId) throw new Error("ACTIVE_YEAR_REQUIRED");

    const [students] = await connection.execute<RowDataPacket[]>(
      `SELECT id,current_status_code,status FROM students WHERE id=:studentId AND deleted_at IS NULL FOR UPDATE`,
      { studentId },
    );
    if (!students[0]) throw new Error("STUDENT_NOT_FOUND");

    const isStudying = students[0].current_status_code === "studying"
      || (!students[0].current_status_code && students[0].status === "กำลังศึกษา");
    if (!isStudying && (classroomId || studentNumber)) throw new Error("INACTIVE_STUDENT_CLASSROOM_DENIED");

    const [oldRows] = await connection.execute<RowDataPacket[]>(
      `SELECT se.classroom_id,se.student_number,se.status,c.class_level,c.room
       FROM student_enrollments se
       LEFT JOIN classrooms c ON c.id=se.classroom_id
       WHERE se.student_id=:studentId AND se.academic_year_id=:activeYearId
       FOR UPDATE`,
      { activeYearId, studentId },
    );

    if (!classroomId) {
      await connection.execute(
        `DELETE FROM student_enrollments WHERE student_id=:studentId AND academic_year_id=:activeYearId`,
        { activeYearId, studentId },
      );
      await connection.execute(
        `UPDATE students SET class_level='',room=0 WHERE id=:studentId`,
        { studentId },
      );
    } else {
      const [classrooms] = await connection.execute<RowDataPacket[]>(
        `SELECT id,class_level,room FROM classrooms WHERE id=:classroomId AND academic_year_id=:activeYearId LIMIT 1`,
        { activeYearId, classroomId },
      );
      const classroom = classrooms[0];
      if (!classroom) throw new Error("CLASSROOM_NOT_FOUND");

      const [duplicates] = await connection.execute<RowDataPacket[]>(
        `SELECT student_id FROM student_enrollments
         WHERE classroom_id=:classroomId AND student_number=:studentNumber AND student_id<>:studentId
         LIMIT 1`,
        { classroomId, studentId, studentNumber },
      );
      if (duplicates[0]) throw new Error("DUPLICATE_STUDENT_NUMBER");

      await connection.execute(
        `INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status,enrolled_at)
         VALUES(:activeYearId,:studentId,:classroomId,:studentNumber,'กำลังศึกษา',CURDATE())
         ON DUPLICATE KEY UPDATE classroom_id=VALUES(classroom_id),
           student_number=VALUES(student_number),status=VALUES(status)`,
        { activeYearId, classroomId, studentId, studentNumber },
      );
      await connection.execute(
        `UPDATE students SET class_level=:classLevel,room=:room WHERE id=:studentId`,
        { classLevel: classroom.class_level, room: classroom.room, studentId },
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values,reason)
       VALUES(:adminId,'update_student_enrollment','student_enrollments',:studentId,:oldValues,:newValues,:reason)`,
      {
        adminId: admin.id,
        studentId,
        oldValues: JSON.stringify(oldRows[0] ?? null),
        newValues: JSON.stringify({ activeYearId, classroomId, studentNumber }),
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
  revalidatePath(`/people/students/${studentId}`);
  revalidatePath("/admin/people");
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
  revalidatePath(`/reports/attendance/students/${studentId}`);
}

export async function updateStudentProfileAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStudentProfileAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลนักเรียนเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateStudentProfileDetailsAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStudentProfileDetailsAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลพื้นฐานนักเรียนเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateTeacherProfileAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateTeacherProfileAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลบุคลากรเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateOwnStaffProfileAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateOwnStaffProfile(formData);
    return { ok: true, message: "บันทึกโปรไฟล์ของคุณเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateStaffProfileDetailsAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStaffProfileDetailsAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลบุคลากรเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateAdvisorAssignmentAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateAdvisorAssignmentAdmin(formData);
    return { ok: true, message: "บันทึกห้องที่ปรึกษาเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateStudentEnrollmentAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStudentEnrollmentAdmin(formData);
    return { ok: true, message: "บันทึกการจัดห้องนักเรียนเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}
