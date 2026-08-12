"use server";

import { revalidatePath } from "next/cache";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";

import { auditJson } from "@/lib/audit-policy";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { DMC_MAX_XLSX_BYTES } from "@/lib/dmc-import-policy";
import { parseDmcStudentWorkbook, type DmcImportIssue, type DmcStudentRow } from "@/lib/dmc-student-import";
import { createImportPreviewToken, verifyImportPreviewToken } from "@/lib/import-preview-token";
import { bangkokNow } from "@/lib/school-time";

export type DmcImportPreviewRow = {
  detail: string;
  key: string;
  row: number;
};

export type DmcImportState = {
  errors: DmcImportIssue[];
  previewRows: DmcImportPreviewRow[];
  previewToken?: string;
  reason?: string;
  status: "idle" | "preview" | "success" | "error";
  summary?: { total: number; updated: number };
};

type ReferenceIds = {
  districtId: number | null;
  ethnicityId: number;
  nationalityId: number;
  provinceId: number | null;
  religionId: number;
  subdistrictId: number | null;
  zipcode: string | null;
};

type DmcPlan = {
  birthDateChanged: boolean;
  refs: ReferenceIds;
  row: DmcStudentRow;
  studentId: number;
};

function emptyState(): DmcImportState {
  return { errors: [], previewRows: [], status: "idle" };
}

function previewSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required");
  return secret;
}

function normalizeName(value: unknown) {
  return String(value ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function lookupKey(value: unknown) {
  return normalizeName(value)
    .replace(/^(จังหวัด|อำเภอ|เขต|ตำบล|แขวง)/, "")
    .replace(/\s/g, "")
    .replace(/อื่น\s*ๆ/g, "อื่นๆ");
}

function hasConfirmedConflict(existing: unknown, incoming: unknown) {
  if (existing === null || existing === undefined || normalizeName(existing) === "") return false;
  if (incoming === null || incoming === undefined || normalizeName(incoming) === "") return false;
  return normalizeName(existing) !== normalizeName(incoming);
}

function parentFullname(parent: RowDataPacket | undefined) {
  return parent ? [parent.firstname, parent.lastname].map(normalizeName).filter(Boolean).join(" ") : "";
}

function decodeWorkbook(base64: string) {
  const normalized = base64.trim();
  if (!normalized) return { error: "กรุณาเลือกไฟล์ Excel จาก DMC", buffer: null };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) return { error: "ข้อมูลไฟล์ Excel ไม่ถูกต้อง", buffer: null };
  const buffer = Buffer.from(normalized, "base64");
  if (!buffer.length || buffer.length > DMC_MAX_XLSX_BYTES) {
    return { error: `ไฟล์ Excel ต้องมีขนาดไม่เกิน ${Math.round(DMC_MAX_XLSX_BYTES / 1000)} KB`, buffer: null };
  }
  if (buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
    return { error: "ไฟล์นี้ไม่ใช่ Excel .xlsx ที่รองรับ", buffer: null };
  }
  return { error: null, buffer };
}

async function activePeriod(connection: PoolConnection, lock = false) {
  const [rows] = await connection.query<RowDataPacket[]>(
    `SELECT ay.id academic_year_id,t.id term_id
     FROM academic_years ay
     JOIN terms t ON t.academic_year_id=ay.id AND t.is_active=TRUE
     WHERE ay.is_active=TRUE
     LIMIT 1${lock ? " FOR UPDATE" : ""}`,
  );
  if (!rows[0]) throw new Error("ยังไม่ได้ตั้งปีการศึกษาและภาคเรียนปัจจุบัน จึงยังนำเข้าข้อมูล DMC ไม่ได้");
  return { academicYearId: Number(rows[0].academic_year_id), termId: Number(rows[0].term_id) };
}

async function referenceMap(connection: PoolConnection, table: string) {
  const [rows] = await connection.query<RowDataPacket[]>(`SELECT id,name_th FROM ${table}`);
  return new Map(rows.map((row) => [lookupKey(row.name_th), Number(row.id)]));
}

async function planDmcImport(connection: PoolConnection, rows: DmcStudentRow[], lock = false) {
  const errors: DmcImportIssue[] = [];
  const plans: DmcPlan[] = [];
  const previewRows: DmcImportPreviewRow[] = [];
  const { academicYearId, termId } = await activePeriod(connection, lock);
  const codes = rows.map((row) => row.studentCode);
  const citizenIds = rows.map((row) => row.citizenId);

  const [studentRows] = await connection.query<RowDataPacket[]>(
    `SELECT s.id,s.student_code,s.citizen_id,s.prefix,s.firstname,s.lastname,
            DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,s.gender,s.religion_id,
            s.nationality_id,s.ethnicity_id,s.blood_type,s.disadvantage_status,
            c.class_level active_class_level,c.room active_room
     FROM students s
     LEFT JOIN student_enrollments se
       ON se.student_id=s.id AND se.academic_year_id=? AND se.status='กำลังศึกษา'
     LEFT JOIN classrooms c ON c.id=se.classroom_id
     WHERE s.student_code IN (?) AND s.deleted_at IS NULL${lock ? " FOR UPDATE" : ""}`,
    [academicYearId, codes],
  );
  const studentByCode = new Map(studentRows.map((row) => [String(row.student_code), row]));
  const studentIds = studentRows.map((row) => Number(row.id));

  const [addressRows] = studentIds.length ? await connection.query<RowDataPacket[]>(
    `SELECT student_id,house_no,moo,road,subdistrict_id,district_id,province_id
     FROM student_addresses WHERE student_id IN (?) AND address_type='ตามทะเบียนบ้าน'`,
    [studentIds],
  ) : [[]];
  const addressByStudentId = new Map(addressRows.map((item) => [Number(item.student_id), item]));
  const [parentRows] = studentIds.length ? await connection.query<RowDataPacket[]>(
    `SELECT spm.student_id,spm.relationship_code,spm.relationship_type,spm.relationship_detail,
            p.prefix,p.firstname,p.lastname,p.occupation
     FROM student_parent_mappings spm JOIN parents p ON p.id=spm.parent_id
     WHERE spm.student_id IN (?)`,
    [studentIds],
  ) : [[]];
  const parentByKey = new Map(parentRows.map((item) => [
    `${Number(item.student_id)}:${String(item.relationship_code || item.relationship_type)}`,
    item,
  ]));
  const [healthRows] = studentIds.length ? await connection.query<RowDataPacket[]>(
    `SELECT student_id,weight_kg,height_cm FROM student_health_records
     WHERE student_id IN (?) AND term_id=? AND deleted_at IS NULL`,
    [studentIds, termId],
  ) : [[]];
  const healthByStudentId = new Map(healthRows.map((item) => [Number(item.student_id), item]));

  const [citizenRows] = await connection.query<RowDataPacket[]>(
    `SELECT student_code,citizen_id FROM students WHERE citizen_id IN (?)`,
    [citizenIds],
  );
  const ownerByCitizenId = new Map(citizenRows.map((row) => [String(row.citizen_id), String(row.student_code)]));

  const [provinceRows] = await connection.query<RowDataPacket[]>(`SELECT id,name_th FROM ref_provinces`);
  const [districtRows] = await connection.query<RowDataPacket[]>(`SELECT id,province_id,name_th FROM ref_districts`);
  const [subdistrictRows] = await connection.query<RowDataPacket[]>(`SELECT id,district_id,name_th,zipcode FROM ref_subdistricts`);
  const religionByName = await referenceMap(connection, "ref_religions");
  const nationalityByName = await referenceMap(connection, "ref_nationalities");
  const ethnicityByName = await referenceMap(connection, "ref_ethnicities");
  const provinceByName = new Map(provinceRows.map((row) => [lookupKey(row.name_th), row]));

  for (const row of rows) {
    const existing = studentByCode.get(row.studentCode);
    if (!existing) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ไม่พบรหัสนักเรียน ${row.studentCode} ในระบบ ระบบจะไม่สร้างนักเรียนใหม่` });
      continue;
    }

    const expectedName = `${normalizeName(existing.prefix)}${normalizeName(existing.firstname)} ${normalizeName(existing.lastname)}`;
    const sourceName = `${normalizeName(row.prefix)}${normalizeName(row.firstname)} ${normalizeName(row.lastname)}`;
    const studentId = Number(existing.id);
    const changedFields: string[] = [];
    if (expectedName !== sourceName) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ชื่อ ${sourceName} ไม่ตรงกับรหัส ${row.studentCode} ในระบบ (${expectedName})` });
    }
    if (!existing.active_class_level) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: นักเรียน ${row.studentCode} ไม่มี enrollment ในปีการศึกษาปัจจุบัน` });
    } else if (lookupKey(existing.active_class_level) !== lookupKey(row.classLevel) || Number(existing.active_room) !== row.room) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ห้องจาก DMC ${row.classLevel}/${row.room} ไม่ตรงกับระบบ ${existing.active_class_level}/${existing.active_room}` });
    }
    if (existing.citizen_id && String(existing.citizen_id) !== row.citizenId) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: เลขบัตรประชาชนเดิมของนักเรียน ${row.studentCode} ไม่ตรงกับไฟล์ DMC` });
    }
    const citizenOwner = ownerByCitizenId.get(row.citizenId);
    if (citizenOwner && citizenOwner !== row.studentCode) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: เลขบัตรประชาชนถูกใช้โดยรหัสนักเรียน ${citizenOwner} แล้ว` });
    }
    if (hasConfirmedConflict(existing.birth_date, row.birthDate)) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: วันเกิดเดิม ${existing.birth_date} ไม่ตรงกับ DMC ${row.birthDate}` });
    } else if (normalizeName(existing.birth_date) !== row.birthDate) changedFields.push("วันเกิด");
    if (hasConfirmedConflict(existing.gender, row.gender)) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: เพศเดิมไม่ตรงกับข้อมูล DMC` });
    } else if (normalizeName(existing.gender) !== row.gender) changedFields.push("เพศ");

    const religionId = religionByName.get(lookupKey(row.religion));
    const nationalityId = nationalityByName.get(lookupKey(row.nationality));
    const ethnicityId = ethnicityByName.get(lookupKey(row.ethnicity));
    if (!religionId) errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ไม่พบศาสนา “${row.religion}” ในข้อมูลอ้างอิง` });
    if (!nationalityId) errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ไม่พบสัญชาติ “${row.nationality}” ในข้อมูลอ้างอิง` });
    if (!ethnicityId) errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ไม่พบเชื้อชาติ “${row.ethnicity}” ในข้อมูลอ้างอิง` });
    for (const [label, existingId, sourceId] of [
      ["ศาสนา", existing.religion_id, religionId],
      ["สัญชาติ", existing.nationality_id, nationalityId],
      ["เชื้อชาติ", existing.ethnicity_id, ethnicityId],
    ] as const) {
      if (existingId && sourceId && Number(existingId) !== sourceId) {
        errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ${label}เดิมไม่ตรงกับข้อมูล DMC` });
      } else if (!existingId && sourceId) changedFields.push(label);
    }
    if (row.bloodType && hasConfirmedConflict(existing.blood_type, row.bloodType)) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: กลุ่มเลือดเดิมไม่ตรงกับข้อมูล DMC` });
    } else if (!existing.blood_type && row.bloodType) changedFields.push("กลุ่มเลือด");

    let provinceId: number | null = null;
    let districtId: number | null = null;
    let subdistrictId: number | null = null;
    let zipcode: string | null = null;
    if (row.address.province || row.address.district || row.address.subdistrict) {
      const province = provinceByName.get(lookupKey(row.address.province));
      if (!province) errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ไม่พบจังหวัด “${row.address.province ?? "-"}”` });
      provinceId = province ? Number(province.id) : null;
      const district = provinceId
        ? districtRows.find((item) => Number(item.province_id) === provinceId && lookupKey(item.name_th) === lookupKey(row.address.district))
        : undefined;
      if (!district) errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ไม่พบอำเภอ “${row.address.district ?? "-"}” ในจังหวัดที่ระบุ` });
      districtId = district ? Number(district.id) : null;
      const subdistrict = districtId
        ? subdistrictRows.find((item) => Number(item.district_id) === districtId && lookupKey(item.name_th) === lookupKey(row.address.subdistrict))
        : undefined;
      if (!subdistrict) errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ไม่พบตำบล “${row.address.subdistrict ?? "-"}” ในอำเภอที่ระบุ` });
      subdistrictId = subdistrict ? Number(subdistrict.id) : null;
      zipcode = subdistrict ? String(subdistrict.zipcode ?? "") || null : null;
    }

    const existingAddress = addressByStudentId.get(studentId);
    if (existingAddress) {
      const addressChecks = [
        ["บ้านเลขที่", existingAddress.house_no, row.address.houseNo],
        ["หมู่", existingAddress.moo, row.address.moo],
        ["ถนน/ซอย", existingAddress.road, row.address.road],
        ["ตำบล", existingAddress.subdistrict_id, subdistrictId],
        ["อำเภอ", existingAddress.district_id, districtId],
        ["จังหวัด", existingAddress.province_id, provinceId],
      ] as const;
      for (const [label, previous, incoming] of addressChecks) {
        if (hasConfirmedConflict(previous, incoming)) errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ${label}ตามทะเบียนบ้านเดิมไม่ตรงกับ DMC` });
      }
    } else if (provinceId && districtId && subdistrictId) changedFields.push("ที่อยู่ตามทะเบียนบ้าน");

    const parentChecks = [
      ["father", "บิดา", row.father],
      ["mother", "มารดา", row.mother],
      ["guardian", "ผู้ปกครอง", row.guardian],
    ] as const;
    for (const [code, type, person] of parentChecks) {
      if (!person) continue;
      const previous = parentByKey.get(`${studentId}:${code}`) ?? parentByKey.get(`${studentId}:${type}`);
      const incomingName = [person.firstname, person.lastname].map(normalizeName).filter(Boolean).join(" ");
      if (previous && lookupKey(parentFullname(previous)) !== lookupKey(incomingName)) {
        errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ชื่อ${type}เดิมไม่ตรงกับข้อมูล DMC` });
      } else if (!previous) changedFields.push(type);
      if (previous && hasConfirmedConflict(previous.occupation, person.occupation)) {
        errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: อาชีพ${type}เดิมไม่ตรงกับข้อมูล DMC` });
      }
      if (code === "guardian" && previous && hasConfirmedConflict(previous.relationship_detail, person.relationship)) {
        errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ความสัมพันธ์ผู้ปกครองเดิมไม่ตรงกับข้อมูล DMC` });
      }
    }

    const previousHealth = healthByStudentId.get(studentId);
    if (!previousHealth || Number(previousHealth.weight_kg) !== row.weightKg || Number(previousHealth.height_cm) !== row.heightCm) changedFields.push("น้ำหนัก/ส่วนสูง");
    if (normalizeName(existing.disadvantage_status) !== normalizeName(row.disadvantageStatus)) changedFields.push("ความด้อยโอกาส");

    if (!religionId || !nationalityId || !ethnicityId) continue;
    plans.push({
      birthDateChanged: String(existing.birth_date ?? "").slice(0, 10) !== row.birthDate,
      refs: { districtId, ethnicityId, nationalityId, provinceId, religionId, subdistrictId, zipcode },
      row,
      studentId,
    });
    previewRows.push({
      detail: `${sourceName} · ${row.classLevel}/${row.room} · ${changedFields.length ? changedFields.join(", ") : "ยืนยันข้อมูลเดิม"}`,
      key: row.studentCode,
      row: row.rowNumber,
    });
  }

  return { errors, plans, previewRows };
}

async function upsertParent(
  connection: PoolConnection,
  studentId: number,
  relationshipCode: "father" | "mother" | "guardian",
  relationshipType: "บิดา" | "มารดา" | "ผู้ปกครอง",
  person: DmcStudentRow["father"] | DmcStudentRow["guardian"],
  relationshipDetail: string | null = null,
) {
  if (!person) return;
  const [mappingRows] = await connection.execute<RowDataPacket[]>(
    `SELECT parent_id FROM student_parent_mappings
     WHERE student_id=:studentId AND (relationship_code=:relationshipCode OR relationship_type=:relationshipType)
     LIMIT 1 FOR UPDATE`,
    { relationshipCode, relationshipType, studentId },
  );
  let parentId = Number(mappingRows[0]?.parent_id ?? 0);
  if (!parentId) {
    const [result] = await connection.execute(
      `INSERT INTO parents(prefix,firstname,lastname,occupation) VALUES(:prefix,:firstname,:lastname,:occupation)`,
      person,
    );
    parentId = Number((result as { insertId: number }).insertId);
    await connection.execute(
      `INSERT INTO student_parent_mappings
        (student_id,parent_id,relationship_type,is_primary_custodian,relationship_code,relationship_detail)
       VALUES(:studentId,:parentId,:relationshipType,:isPrimary,:relationshipCode,:relationshipDetail)`,
      { isPrimary: relationshipCode === "guardian", parentId, relationshipCode, relationshipDetail, relationshipType, studentId },
    );
  } else {
    await connection.execute(
      `UPDATE student_parent_mappings SET relationship_code=:relationshipCode,
        relationship_detail=COALESCE(:relationshipDetail,relationship_detail)
       WHERE student_id=:studentId AND parent_id=:parentId AND relationship_type=:relationshipType`,
      { parentId, relationshipCode, relationshipDetail, relationshipType, studentId },
    );
    await connection.execute(
      `UPDATE parents SET prefix=:prefix,firstname=:firstname,lastname=:lastname,
        occupation=COALESCE(:occupation,occupation) WHERE id=:parentId`,
      { ...person, parentId },
    );
  }
}

async function commitPlans(connection: PoolConnection, plans: DmcPlan[], actorUserId: number, reason: string, termId: number, academicYearId: number) {
  for (const plan of plans) {
    const { refs, row, studentId } = plan;
    await connection.execute(
      `UPDATE students SET citizen_id=:citizenId,gender=:gender,birth_date=:birthDate,
        blood_type=COALESCE(:bloodType,blood_type),religion_id=:religionId,
        nationality_id=:nationalityId,ethnicity_id=:ethnicityId,disadvantage_status=:disadvantageStatus
       WHERE id=:studentId`,
      { ...refs, ...row, studentId },
    );
    if (plan.birthDateChanged) {
      await connection.execute(`UPDATE student_accounts SET session_version=session_version+1 WHERE student_id=:studentId`, { studentId });
    }
    if (refs.provinceId && refs.districtId && refs.subdistrictId) {
      await connection.execute(
        `INSERT INTO student_addresses
          (student_id,address_type,house_no,moo,road,subdistrict_id,district_id,province_id,zipcode)
         VALUES(:studentId,'ตามทะเบียนบ้าน',:houseNo,:moo,:road,:subdistrictId,:districtId,:provinceId,:zipcode)
         ON DUPLICATE KEY UPDATE house_no=COALESCE(VALUES(house_no),house_no),
          moo=COALESCE(VALUES(moo),moo),road=COALESCE(VALUES(road),road),
          subdistrict_id=VALUES(subdistrict_id),district_id=VALUES(district_id),
          province_id=VALUES(province_id),zipcode=VALUES(zipcode)`,
        { ...refs, ...row.address, studentId },
      );
    }
    await connection.execute(
      `INSERT INTO student_health_records
        (student_id,academic_year_id,term_id,weight_kg,height_cm,recorded_at)
       VALUES(:studentId,:academicYearId,:termId,:weightKg,:heightCm,:recordedAt)
       ON DUPLICATE KEY UPDATE weight_kg=VALUES(weight_kg),height_cm=VALUES(height_cm),
        recorded_at=VALUES(recorded_at),deleted_at=NULL,deleted_by_user_id=NULL,delete_reason=NULL`,
      { academicYearId, heightCm: row.heightCm, recordedAt: bangkokNow().date, studentId, termId, weightKg: row.weightKg },
    );
    await upsertParent(connection, studentId, "father", "บิดา", row.father);
    await upsertParent(connection, studentId, "mother", "มารดา", row.mother);
    await upsertParent(connection, studentId, "guardian", "ผู้ปกครอง", row.guardian, row.guardian?.relationship ?? null);
  }
  await connection.execute(
    `INSERT INTO audit_logs(actor_user_id,action,entity_table,new_values,reason)
     VALUES(:actorUserId,'import_dmc_student_enrichment','students',:newValues,:reason)`,
    { actorUserId, newValues: auditJson({ total: plans.length, fields: ["citizenId", "birthDate", "address", "parents", "weightKg", "heightCm", "disadvantageStatus"] }), reason },
  );
  return { total: plans.length, updated: plans.length };
}

function errorState(reason: string, error: unknown): DmcImportState {
  return {
    errors: [{ message: error instanceof Error ? error.message : "เกิดข้อผิดพลาดระหว่างนำเข้าข้อมูล DMC" }],
    previewRows: [], reason, status: "error",
  };
}

async function previewDmc(base64: string, reason: string, actorUserId: number): Promise<DmcImportState> {
  const decoded = decodeWorkbook(base64);
  if (decoded.error || !decoded.buffer) return { ...emptyState(), errors: [{ message: decoded.error ?? "อ่านไฟล์ไม่ได้" }], reason, status: "error" };
  try {
    const parsed = await parseDmcStudentWorkbook(decoded.buffer);
    if (parsed.errors.length) return { errors: parsed.errors, previewRows: [], reason, status: "error" };
    const connection = await db.getConnection();
    try {
      const result = await planDmcImport(connection, parsed.rows);
      return {
        errors: result.errors,
        previewRows: result.previewRows.slice(0, 30),
        previewToken: result.errors.length ? undefined : createImportPreviewToken(previewSecret(), { actorUserId, csv: base64, kind: "dmc", reason }),
        reason,
        status: result.errors.length ? "error" : "preview",
        summary: { total: result.previewRows.length, updated: result.previewRows.length },
      };
    } finally {
      connection.release();
    }
  } catch (error) {
    return errorState(reason, error);
  }
}

async function commitDmc(base64: string, reason: string, actorUserId: number, token: string): Promise<DmcImportState> {
  const decoded = decodeWorkbook(base64);
  if (decoded.error || !decoded.buffer) return { ...emptyState(), errors: [{ message: decoded.error ?? "อ่านไฟล์ไม่ได้" }], reason, status: "error" };
  if (!verifyImportPreviewToken(previewSecret(), token, { actorUserId, csv: base64, kind: "dmc", reason })) {
    return { ...emptyState(), errors: [{ message: "ไฟล์หรือเหตุผลเปลี่ยนไป หรือ Preview หมดอายุ กรุณาตรวจสอบข้อมูลใหม่ก่อนยืนยัน" }], reason, status: "error" };
  }

  const connection = await db.getConnection();
  let lockAcquired = false;
  let transactionStarted = false;
  try {
    const parsed = await parseDmcStudentWorkbook(decoded.buffer);
    if (parsed.errors.length) return { errors: parsed.errors, previewRows: [], reason, status: "error" };
    const [lockRows] = await connection.execute<RowDataPacket[]>(`SELECT GET_LOCK('ncss2026:import:dmc',5) acquired`);
    lockAcquired = Number(lockRows[0]?.acquired) === 1;
    if (!lockAcquired) throw new Error("มีการนำเข้าข้อมูล DMC กำลังทำงานอยู่ กรุณารอสักครู่แล้วลองใหม่");
    await connection.beginTransaction();
    transactionStarted = true;
    const period = await activePeriod(connection, true);
    const result = await planDmcImport(connection, parsed.rows, true);
    if (result.errors.length) {
      await connection.rollback();
      transactionStarted = false;
      return { errors: result.errors, previewRows: result.previewRows.slice(0, 30), reason, status: "error" };
    }
    const summary = await commitPlans(connection, result.plans, actorUserId, reason, period.termId, period.academicYearId);
    await connection.commit();
    transactionStarted = false;
    revalidatePath("/admin/import-export");
    revalidatePath("/people");
    revalidatePath("/student-care");
    revalidatePath("/information");
    return { errors: [], previewRows: [], reason: "", status: "success", summary };
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    return errorState(reason, error);
  } finally {
    if (lockAcquired) await connection.execute(`SELECT RELEASE_LOCK('ncss2026:import:dmc')`).catch(() => undefined);
    connection.release();
  }
}

export async function dmcImportAction(_previousState: DmcImportState, formData: FormData): Promise<DmcImportState> {
  const admin = await requireRole(["admin"]);
  const intent = String(formData.get("intent") ?? "preview");
  const base64 = String(formData.get("xlsxBase64") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!reason) return { ...emptyState(), errors: [{ message: "กรุณาระบุเหตุผลการนำเข้าเพื่อบันทึก audit log" }], status: "error" };
  if (reason.length > 255) return { ...emptyState(), errors: [{ message: "เหตุผลการนำเข้าต้องไม่เกิน 255 ตัวอักษร" }], reason, status: "error" };
  if (!['preview', 'commit'].includes(intent)) return { ...emptyState(), errors: [{ message: "คำสั่งนำเข้าไม่ถูกต้อง" }], reason, status: "error" };
  return intent === "commit"
    ? commitDmc(base64, reason, admin.id, String(formData.get("previewToken") ?? ""))
    : previewDmc(base64, reason, admin.id);
}
