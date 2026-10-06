import type { ResultSetHeader, RowDataPacket } from "mysql2";

import { db } from "@/lib/db";
import {
  optionalCitizenId,
  optionalDate as validatedOptionalDate,
  optionalDecimal as validatedOptionalDecimal,
  optionalInteger as validatedOptionalInteger,
  optionalPhone,
  optionalPositiveInteger,
  optionalText as validatedOptionalText,
  optionalThaiZipcode,
  requiredPositiveInteger,
  requiredText as validatedRequiredText,
} from "@/lib/form-validation";
import { parseParentFullname } from "@/lib/parent-name";

function text(value: FormDataEntryValue | null, field = "TEXT", maxLength = 255) {
  return validatedOptionalText(value, field, maxLength) ?? "";
}

export function nullableText(value: FormDataEntryValue | null, field = "TEXT", maxLength = 255) {
  return validatedOptionalText(value, field, maxLength);
}

export function nullableNumber(value: FormDataEntryValue | null, field = "REFERENCE_ID") {
  return optionalPositiveInteger(value, field);
}

export function nullableUnsignedInteger(value: FormDataEntryValue | null, field = "INTEGER", max = 255) {
  return validatedOptionalInteger(value, field, { min: 0, max });
}

export function nullableDecimal(value: FormDataEntryValue | null, field = "DECIMAL", max = 99_999_999.99) {
  return validatedOptionalDecimal(value, field, { min: 0, max, maxDecimals: 2 });
}

export function requiredNumber(value: FormDataEntryValue | null, field = "REQUIRED_NUMBER") {
  return requiredPositiveInteger(value, field);
}

export function nullableDate(value: FormDataEntryValue | null, field = "DATE") {
  return validatedOptionalDate(value, field);
}

export async function lookupName(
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

export async function lookupStaffPositionName(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  id: number,
  userId: number,
) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT sp.name_th
     FROM staff_positions sp
     WHERE sp.id=:id
       AND (sp.is_active=TRUE OR EXISTS (
         SELECT 1 FROM teachers t
         WHERE t.user_id=:userId AND t.position_id=sp.id AND t.deleted_at IS NULL
       ))
     LIMIT 1`,
    { id, userId },
  );
  const name = rows[0]?.name_th ? String(rows[0].name_th) : "";
  if (!name) throw new Error("MASTER_DATA_NOT_FOUND");
  return name;
}

export async function assertSelectableDepartment(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  id: number | null,
  userId: number,
) {
  if (!id) return;
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT sd.id
     FROM staff_departments sd
     WHERE sd.id=:id
       AND (sd.is_active=TRUE OR EXISTS (
         SELECT 1 FROM teachers t
         WHERE t.user_id=:userId AND t.primary_department_id=sd.id AND t.deleted_at IS NULL
       ))
     LIMIT 1`,
    { id, userId },
  );
  if (!rows[0]) throw new Error("MASTER_DATA_NOT_FOUND");
}

export function legacyStudentStatus(statusCode: string | null) {
  if (statusCode === "graduated") return "จบการศึกษา";
  if (statusCode && statusCode !== "studying") return "จำหน่าย";
  return "กำลังศึกษา";
}

async function deleteOrphanParents(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  parentIds: number[],
) {
  for (const parentId of new Set(parentIds.filter(Boolean))) {
    await connection.execute(
      `DELETE FROM parents
       WHERE id=:parentId
         AND NOT EXISTS (
           SELECT 1 FROM student_parent_mappings WHERE parent_id=:parentId
         )`,
      { parentId },
    );
  }
}

export async function upsertStudentAddress(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  formData: FormData,
  studentId: number,
  addressType: "ตามทะเบียนบ้าน" | "ปัจจุบัน",
  prefix: "registered" | "current",
) {
  const fieldPrefix = prefix.toUpperCase();
  const data = {
    addressType,
    districtId: nullableNumber(formData.get(`${prefix}DistrictId`), `${fieldPrefix}_DISTRICT_ID`),
    distanceToSchoolKm: validatedOptionalDecimal(
      formData.get(`${prefix}DistanceToSchoolKm`),
      `${fieldPrefix}_DISTANCE`,
      { min: 0, max: 999.99, maxDecimals: 2 },
    ),
    houseNo: nullableText(formData.get(`${prefix}HouseNo`), `${fieldPrefix}_HOUSE_NO`, 30),
    houseRegistrationCode: nullableText(
      formData.get(`${prefix}HouseRegistrationCode`),
      `${fieldPrefix}_HOUSE_REGISTRATION_CODE`,
      50,
    ),
    latitude: validatedOptionalDecimal(formData.get(`${prefix}Latitude`), `${fieldPrefix}_LATITUDE`, {
      min: -90,
      max: 90,
      maxDecimals: 7,
    }),
    longitude: validatedOptionalDecimal(formData.get(`${prefix}Longitude`), `${fieldPrefix}_LONGITUDE`, {
      min: -180,
      max: 180,
      maxDecimals: 7,
    }),
    moo: nullableText(formData.get(`${prefix}Moo`), `${fieldPrefix}_MOO`, 10),
    phoneNumber: optionalPhone(formData.get(`${prefix}PhoneNumber`), `${fieldPrefix}_PHONE`),
    provinceId: nullableNumber(formData.get(`${prefix}ProvinceId`), `${fieldPrefix}_PROVINCE_ID`),
    road: nullableText(formData.get(`${prefix}Road`), `${fieldPrefix}_ROAD`, 100),
    soi: nullableText(formData.get(`${prefix}Soi`), `${fieldPrefix}_SOI`, 100),
    subdistrictId: nullableNumber(formData.get(`${prefix}SubdistrictId`), `${fieldPrefix}_SUBDISTRICT_ID`),
    travelCostBaht: nullableDecimal(formData.get(`${prefix}TravelCostBaht`), `${fieldPrefix}_TRAVEL_COST`),
    travelMethod: nullableText(formData.get(`${prefix}TravelMethod`), `${fieldPrefix}_TRAVEL_METHOD`, 50),
    travelTimeMinutes: nullableUnsignedInteger(
      formData.get(`${prefix}TravelTimeMinutes`),
      `${fieldPrefix}_TRAVEL_TIME`,
      65_535,
    ),
    zipcode: optionalThaiZipcode(formData.get(`${prefix}Zipcode`), `${fieldPrefix}_ZIPCODE`),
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

export async function upsertStudentParent(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  formData: FormData,
  studentId: number,
  prefix: "father" | "mother" | "guardian",
  relationshipType: "บิดา" | "มารดา" | "ผู้ปกครอง",
) {
  const fieldPrefix = prefix.toUpperCase();
  const fullname = text(formData.get(`${prefix}Name`), `${fieldPrefix}_NAME`, 201);
  const citizenId = optionalCitizenId(formData.get(`${prefix}CitizenId`), `${fieldPrefix}_CITIZEN_ID`);
  const monthlyIncome = nullableDecimal(formData.get(`${prefix}MonthlyIncome`), `${fieldPrefix}_INCOME`);
  const occupation = nullableText(formData.get(`${prefix}Occupation`), `${fieldPrefix}_OCCUPATION`, 100);
  const phoneNumber = optionalPhone(formData.get(`${prefix}PhoneNumber`), `${fieldPrefix}_PHONE`);
  const relationshipCode = prefix;
  const relationshipDetail = prefix === "guardian"
    ? nullableText(formData.get("guardianRelationshipDetail"), "GUARDIAN_RELATIONSHIP_DETAIL", 80)
    : null;
  const hasParent = Boolean(fullname || citizenId || monthlyIncome !== null || occupation || phoneNumber);
  if (hasParent && !fullname) throw new Error("PARENT_NAME_REQUIRED");

  const [existingMappings] = await connection.execute<RowDataPacket[]>(
    `SELECT spm.parent_id,p.prefix
     FROM student_parent_mappings spm
     INNER JOIN parents p ON p.id=spm.parent_id
     WHERE spm.student_id=:studentId AND (spm.relationship_code=:relationshipCode OR spm.relationship_type=:relationshipType)
     FOR UPDATE`,
    { relationshipCode, relationshipType, studentId },
  );
  const existingParentIds = existingMappings.map((mapping) => Number(mapping.parent_id)).filter(Boolean);

  if (!hasParent) {
    await connection.execute(
      `DELETE FROM student_parent_mappings
       WHERE student_id=:studentId AND (relationship_code=:relationshipCode OR relationship_type=:relationshipType)`,
      { relationshipCode, relationshipType, studentId },
    );
    await deleteOrphanParents(connection, existingParentIds);
    return null;
  }
  const nameParts = parseParentFullname(
    fullname,
    existingMappings[0]?.prefix ? String(existingMappings[0].prefix) : null,
  );
  const parentValues = {
    citizenId,
    firstname: validatedRequiredText(nameParts.firstname || "-", `${fieldPrefix}_FIRSTNAME`, 100),
    lastname: nullableText(nameParts.lastname, `${fieldPrefix}_LASTNAME`, 100) ?? "",
    monthlyIncome,
    occupation,
    phoneNumber,
    prefix: nullableText(nameParts.prefix, `${fieldPrefix}_PREFIX`, 20),
  };

  let identityParentId: number | null = null;
  if (citizenId) {
    const [identityRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM parents WHERE citizen_id=:citizenId LIMIT 1 FOR UPDATE`,
      { citizenId },
    );
    identityParentId = Number(identityRows[0]?.id ?? 0) || null;
  } else if (phoneNumber && nameParts.firstname) {
    const [identityRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM parents
       WHERE citizen_id IS NULL AND firstname=:firstname AND lastname=:lastname
         AND phone_number=:phoneNumber
       ORDER BY id LIMIT 1 FOR UPDATE`,
      {
        firstname: parentValues.firstname,
        lastname: parentValues.lastname,
        phoneNumber,
      },
    );
    identityParentId = Number(identityRows[0]?.id ?? 0) || null;
  }

  let parentId = identityParentId ?? existingParentIds[0] ?? null;
  if (parentId) {
    await connection.execute(
      `UPDATE parents
       SET citizen_id=:citizenId,prefix=:prefix,firstname=:firstname,lastname=:lastname,
           occupation=:occupation,monthly_income=:monthlyIncome,phone_number=:phoneNumber
       WHERE id=:parentId`,
      { ...parentValues, parentId },
    );
  } else {
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO parents(citizen_id,prefix,firstname,lastname,occupation,monthly_income,phone_number)
       VALUES(:citizenId,:prefix,:firstname,:lastname,:occupation,:monthlyIncome,:phoneNumber)
       ON DUPLICATE KEY UPDATE
         id=LAST_INSERT_ID(id),
         prefix=VALUES(prefix),firstname=VALUES(firstname),lastname=VALUES(lastname),
         occupation=VALUES(occupation),monthly_income=VALUES(monthly_income),
         phone_number=VALUES(phone_number)`,
      parentValues,
    );
    parentId = result.insertId;
  }

  await connection.execute(
    `DELETE FROM student_parent_mappings
     WHERE student_id=:studentId AND (relationship_code=:relationshipCode OR relationship_type=:relationshipType)`,
    { relationshipCode, relationshipType, studentId },
  );
  await connection.execute(
    `INSERT INTO student_parent_mappings
      (student_id,parent_id,relationship_type,relationship_code,relationship_detail,is_primary_custodian)
     VALUES(:studentId,:parentId,:relationshipType,:relationshipCode,:relationshipDetail,:isPrimaryCustodian)
     ON DUPLICATE KEY UPDATE relationship_detail=VALUES(relationship_detail),
       is_primary_custodian=VALUES(is_primary_custodian)`,
    {
      isPrimaryCustodian: prefix === "guardian",
      parentId,
      relationshipCode,
      relationshipDetail,
      relationshipType,
      studentId,
    },
  );
  await deleteOrphanParents(
    connection,
    existingParentIds.filter((existingParentId) => existingParentId !== parentId),
  );

  return { parentId, relationshipCode, relationshipDetail, relationshipType, ...parentValues };
}
