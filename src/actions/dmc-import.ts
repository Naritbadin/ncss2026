"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";

import { auditJson } from "@/lib/audit-policy";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { classifyDmcPlannedAction, classifyDmcStudentImport, dmcStudentNeedsReentry } from "@/lib/dmc-authoritative-import";
import { DMC_MAX_XLSX_BYTES } from "@/lib/dmc-import-policy";
import { parseDmcStudentWorkbook, type DmcImportIssue, type DmcStudentRow } from "@/lib/dmc-student-import";
import { createImportPreviewToken, verifyImportPreviewToken } from "@/lib/import-preview-token";
import { hashPassword } from "@/lib/password";
import { bangkokNow } from "@/lib/school-time";
import { reopenStudentEnrollment } from "@/lib/student-lifecycle-enrollment";

export type DmcImportPreviewRow = {
  action: "create" | "update" | "skip";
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
  summary?: { created: number; moved: number; skipped: number; total: number; updated: number };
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
  action: "create" | "update" | "skip";
  advisorId: number;
  birthDateChanged: boolean;
  classroomId: number;
  moved: boolean;
  previousStatusCode: string | null;
  refs: ReferenceIds;
  row: DmcStudentRow;
  studentId: number | null;
  studentNumber: number | null;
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

function parentFullname(parent: RowDataPacket | undefined) {
  return parent ? [parent.firstname, parent.lastname].map(normalizeName).filter(Boolean).join(" ") : "";
}

async function ensureDmcReferences(connection: PoolConnection, rows: DmcStudentRow[]) {
  for (const [table, names] of [
    ["ref_religions", rows.map((row) => row.religion)],
    ["ref_nationalities", rows.map((row) => row.nationality)],
    ["ref_ethnicities", rows.map((row) => row.ethnicity)],
  ] as const) {
    const existing = await referenceMap(connection, table);
    for (const name of new Set(names.map(normalizeName).filter(Boolean))) {
      if (!existing.has(lookupKey(name))) await connection.execute(`INSERT IGNORE INTO ${table}(name_th) VALUES(?)`, [name]);
    }
  }

  const [provinceRows] = await connection.query<RowDataPacket[]>(`SELECT id,name_th FROM ref_provinces`);
  const [districtRows] = await connection.query<RowDataPacket[]>(`SELECT id,province_id,name_th FROM ref_districts`);
  const [subdistrictRows] = await connection.query<RowDataPacket[]>(`SELECT id,district_id,name_th FROM ref_subdistricts`);
  const provinceByName = new Map(provinceRows.map((item) => [lookupKey(item.name_th), Number(item.id)]));
  const districtByName = new Map(districtRows.map((item) => [`${Number(item.province_id)}:${lookupKey(item.name_th)}`, Number(item.id)]));
  const subdistrictByName = new Map(subdistrictRows.map((item) => [`${Number(item.district_id)}:${lookupKey(item.name_th)}`, Number(item.id)]));
  for (const row of rows) {
    const provinceName = normalizeName(row.address.province);
    const districtName = normalizeName(row.address.district);
    const subdistrictName = normalizeName(row.address.subdistrict);
    if (!provinceName || !districtName || !subdistrictName) continue;
    let provinceId = provinceByName.get(lookupKey(provinceName));
    if (!provinceId) {
      const [result] = await connection.execute(`INSERT INTO ref_provinces(name_th) VALUES(?)`, [provinceName]);
      provinceId = Number((result as { insertId: number }).insertId);
      provinceByName.set(lookupKey(provinceName), provinceId);
    }
    const districtKey = `${provinceId}:${lookupKey(districtName)}`;
    let districtId = districtByName.get(districtKey);
    if (!districtId) {
      const [result] = await connection.execute(`INSERT INTO ref_districts(province_id,name_th) VALUES(?,?)`, [provinceId, districtName]);
      districtId = Number((result as { insertId: number }).insertId);
      districtByName.set(districtKey, districtId);
    }
    const subdistrictKey = `${districtId}:${lookupKey(subdistrictName)}`;
    if (!subdistrictByName.has(subdistrictKey)) {
      const [result] = await connection.execute(
        `INSERT INTO ref_subdistricts(district_id,name_th,zipcode) VALUES(?,?,NULL)`,
        [districtId, subdistrictName],
      );
      subdistrictByName.set(subdistrictKey, Number((result as { insertId: number }).insertId));
    }
  }
}

async function planDmcImport(connection: PoolConnection, rows: DmcStudentRow[], lock = false, createReferences = false) {
  const errors: DmcImportIssue[] = [];
  const plans: DmcPlan[] = [];
  const previewRows: DmcImportPreviewRow[] = [];
  const { academicYearId, termId } = await activePeriod(connection, lock);
  if (createReferences) await ensureDmcReferences(connection, rows);
  const codes = rows.map((row) => row.studentCode);
  const citizenIds = rows.map((row) => row.citizenId);

  const [studentRows] = await connection.query<RowDataPacket[]>(
    `SELECT s.id,s.student_code,s.citizen_id,s.prefix,s.firstname,s.lastname,
            DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,s.gender,s.religion_id,
            s.nationality_id,s.ethnicity_id,s.blood_type,s.disadvantage_status,
            s.current_status_code,s.status,s.deleted_at,s.class_level,s.room,s.advisor_id,
            (SELECT sa.username FROM student_accounts sa WHERE sa.student_id=s.id LIMIT 1) student_account_username,
            se.classroom_id active_classroom_id,se.student_number,
            c.class_level active_class_level,c.room active_room
     FROM students s
     LEFT JOIN student_enrollments se
       ON se.student_id=s.id AND se.academic_year_id=? AND se.status='กำลังศึกษา'
     LEFT JOIN classrooms c ON c.id=se.classroom_id
     WHERE s.student_code IN (?)${lock ? " FOR UPDATE" : ""}`,
    [academicYearId, codes],
  );
  const studentByCode = new Map(studentRows.map((row) => [String(row.student_code), row]));
  const studentIds = studentRows.map((row) => Number(row.id));

  const [addressRows] = studentIds.length ? await connection.query<RowDataPacket[]>(
    `SELECT student_id,house_no,moo,road,subdistrict_id,district_id,province_id,zipcode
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

  const [classroomRows] = await connection.query<RowDataPacket[]>(
    `SELECT c.id,c.class_level,c.room,
            (SELECT ca.teacher_user_id FROM classroom_advisors ca
             JOIN users u ON u.id=ca.teacher_user_id AND u.deleted_at IS NULL
             JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
             WHERE ca.classroom_id=c.id AND t.employment_status='ปฏิบัติงาน'
             ORDER BY ca.is_primary DESC,ca.id LIMIT 1) advisor_id
     FROM classrooms c WHERE c.academic_year_id=?`,
    [academicYearId],
  );
  const classroomByKey = new Map(classroomRows.map((item) => [
    `${lookupKey(item.class_level)}:${Number(item.room)}`,
    item,
  ]));

  const [provinceRows] = await connection.query<RowDataPacket[]>(`SELECT id,name_th FROM ref_provinces`);
  const [districtRows] = await connection.query<RowDataPacket[]>(`SELECT id,province_id,name_th FROM ref_districts`);
  const [subdistrictRows] = await connection.query<RowDataPacket[]>(`SELECT id,district_id,name_th,zipcode FROM ref_subdistricts`);
  const religionByName = await referenceMap(connection, "ref_religions");
  const nationalityByName = await referenceMap(connection, "ref_nationalities");
  const ethnicityByName = await referenceMap(connection, "ref_ethnicities");
  const provinceByName = new Map(provinceRows.map((row) => [lookupKey(row.name_th), row]));

  for (const row of rows) {
    const existing = studentByCode.get(row.studentCode);
    if (existing && dmcStudentNeedsReentry({
      currentStatusCode: String(existing.current_status_code ?? "") || null,
      legacyStatus: String(existing.status ?? "") || null,
      deleted: Boolean(existing.deleted_at),
    })) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: นักเรียนรหัส ${row.studentCode} ไม่ได้กำลังศึกษา กรุณารับกลับผ่านงานทะเบียนและเลือกห้อง/เลขที่ใหม่ก่อนนำเข้า DMC` });
      continue;
    }
    const classroom = classroomByKey.get(`${lookupKey(row.classLevel)}:${row.room}`);
    if (!classroom) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ไม่พบห้อง ${row.classLevel}/${row.room} ในปีการศึกษาปัจจุบัน` });
      continue;
    }
    if (!classroom.advisor_id) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ห้อง ${row.classLevel}/${row.room} ยังไม่มีครูที่ปรึกษาที่ปฏิบัติงานอยู่` });
      continue;
    }

    const sourceName = `${normalizeName(row.prefix)}${normalizeName(row.firstname)} ${normalizeName(row.lastname)}`;
    const studentId = existing ? Number(existing.id) : null;
    const classification = classifyDmcStudentImport({
      currentClassroomId: existing?.active_classroom_id ? Number(existing.active_classroom_id) : null,
      existingStudentId: studentId,
      targetClassroomId: Number(classroom.id),
    });
    const changedFields: string[] = [];
    if (!existing) changedFields.push("สร้างนักเรียนและ enrollment");
    else {
      if (normalizeName(existing.prefix) !== normalizeName(row.prefix)
        || normalizeName(existing.firstname) !== normalizeName(row.firstname)
        || normalizeName(existing.lastname) !== normalizeName(row.lastname)) changedFields.push("ชื่อ-นามสกุล");
      if (classification.moved) changedFields.push(`ย้ายไป ${row.classLevel}/${row.room}`);
      if (normalizeName(existing.citizen_id) !== row.citizenId) changedFields.push("เลขบัตรประชาชน");
      if (normalizeName(existing.class_level) !== row.classLevel || Number(existing.room) !== row.room) changedFields.push("ข้อมูลห้องเดิม");
      if (Number(existing.advisor_id) !== Number(classroom.advisor_id)) changedFields.push("ครูที่ปรึกษา");
      if (normalizeName(existing.status) !== "กำลังศึกษา" || existing.deleted_at) changedFields.push("สถานะนักเรียน");
      if (normalizeName(existing.student_account_username) !== row.studentCode) changedFields.push("บัญชีนักเรียน");
    }
    const citizenOwner = ownerByCitizenId.get(row.citizenId);
    if (citizenOwner && citizenOwner !== row.studentCode) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: เลขบัตรประชาชนถูกใช้โดยรหัสนักเรียน ${citizenOwner} แล้ว` });
    }
    if (normalizeName(existing?.birth_date) !== row.birthDate) changedFields.push("วันเกิด");
    if (normalizeName(existing?.gender) !== row.gender) changedFields.push("เพศ");

    const religionId = religionByName.get(lookupKey(row.religion));
    const nationalityId = nationalityByName.get(lookupKey(row.nationality));
    const ethnicityId = ethnicityByName.get(lookupKey(row.ethnicity));
    if (!religionId || !nationalityId || !ethnicityId) changedFields.push("เพิ่มข้อมูลอ้างอิง");
    for (const [label, existingId, sourceId] of [
      ["ศาสนา", existing?.religion_id, religionId],
      ["สัญชาติ", existing?.nationality_id, nationalityId],
      ["เชื้อชาติ", existing?.ethnicity_id, ethnicityId],
    ] as const) {
      if (sourceId && Number(existingId) !== sourceId) changedFields.push(label);
    }
    if (normalizeName(existing?.blood_type) !== normalizeName(row.bloodType)) changedFields.push("กลุ่มเลือด");

    let provinceId: number | null = null;
    let districtId: number | null = null;
    let subdistrictId: number | null = null;
    let zipcode: string | null = null;
    if (row.address.province || row.address.district || row.address.subdistrict) {
      const province = provinceByName.get(lookupKey(row.address.province));
      provinceId = province ? Number(province.id) : null;
      const district = provinceId
        ? districtRows.find((item) => Number(item.province_id) === provinceId && lookupKey(item.name_th) === lookupKey(row.address.district))
        : undefined;
      districtId = district ? Number(district.id) : null;
      const subdistrict = districtId
        ? subdistrictRows.find((item) => Number(item.district_id) === districtId && lookupKey(item.name_th) === lookupKey(row.address.subdistrict))
        : undefined;
      subdistrictId = subdistrict ? Number(subdistrict.id) : null;
      zipcode = subdistrict ? String(subdistrict.zipcode ?? "") || null : null;
      if (!province || !district || !subdistrict) changedFields.push("เพิ่มจังหวัด/อำเภอ/ตำบล");
    }

    const existingAddress = studentId ? addressByStudentId.get(studentId) : undefined;
    if (existingAddress) {
      if (normalizeName(existingAddress.house_no) !== normalizeName(row.address.houseNo)
        || normalizeName(existingAddress.moo) !== normalizeName(row.address.moo)
        || normalizeName(existingAddress.road) !== normalizeName(row.address.road)
        || Number(existingAddress.subdistrict_id) !== subdistrictId
        || Number(existingAddress.district_id) !== districtId
        || Number(existingAddress.province_id) !== provinceId
        || normalizeName(existingAddress.zipcode) !== normalizeName(zipcode)) changedFields.push("ที่อยู่ตามทะเบียนบ้าน");
    } else if (provinceId && districtId && subdistrictId) changedFields.push("ที่อยู่ตามทะเบียนบ้าน");

    const parentChecks = [
      ["father", "บิดา", row.father],
      ["mother", "มารดา", row.mother],
      ["guardian", "ผู้ปกครอง", row.guardian],
    ] as const;
    for (const [code, type, person] of parentChecks) {
      if (!person) continue;
      const previous = studentId ? parentByKey.get(`${studentId}:${code}`) ?? parentByKey.get(`${studentId}:${type}`) : undefined;
      const incomingName = [person.firstname, person.lastname].map(normalizeName).filter(Boolean).join(" ");
      const expectedRelationshipDetail = code === "guardian" ? person.relationship : null;
      if (!previous
        || normalizeName(previous.relationship_code) !== code
        || normalizeName(previous.relationship_detail) !== normalizeName(expectedRelationshipDetail)
        || normalizeName(previous.prefix) !== normalizeName(person.prefix)
        || lookupKey(parentFullname(previous)) !== lookupKey(incomingName)
        || normalizeName(previous.occupation) !== normalizeName(person.occupation)) changedFields.push(type);
    }

    const previousHealth = studentId ? healthByStudentId.get(studentId) : undefined;
    if (!previousHealth || Number(previousHealth.weight_kg) !== row.weightKg || Number(previousHealth.height_cm) !== row.heightCm) changedFields.push("น้ำหนัก/ส่วนสูง");
    if (normalizeName(existing?.disadvantage_status) !== normalizeName(row.disadvantageStatus)) changedFields.push("ความด้อยโอกาส");

    if (createReferences && (!religionId || !nationalityId || !ethnicityId)) {
      errors.push({ row: row.rowNumber, message: `แถวที่ ${row.rowNumber}: ไม่สามารถสร้างข้อมูลอ้างอิงจาก DMC ได้` });
      continue;
    }
    const plannedAction = classifyDmcPlannedAction({
      action: classification.action,
      isCompleteMatch: changedFields.length === 0,
      moved: classification.moved,
      previousStatusCode: existing ? String(existing.current_status_code ?? "") || null : null,
    });
    plans.push({
      action: plannedAction,
      advisorId: Number(classroom.advisor_id),
      birthDateChanged: Boolean(existing) && String(existing?.birth_date ?? "").slice(0, 10) !== row.birthDate,
      classroomId: Number(classroom.id),
      moved: classification.moved,
      previousStatusCode: existing ? String(existing.current_status_code ?? "") || null : null,
      refs: { districtId, ethnicityId: ethnicityId ?? 0, nationalityId: nationalityId ?? 0, provinceId, religionId: religionId ?? 0, subdistrictId, zipcode },
      row,
      studentId,
      studentNumber: existing && !classification.moved && existing.student_number != null
        ? Number(existing.student_number) : null,
    });
    previewRows.push({
      action: plannedAction,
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
        relationship_detail=:relationshipDetail
       WHERE student_id=:studentId AND parent_id=:parentId AND relationship_type=:relationshipType`,
      { parentId, relationshipCode, relationshipDetail, relationshipType, studentId },
    );
    await connection.execute(
      `UPDATE parents SET prefix=:prefix,firstname=:firstname,lastname=:lastname,
        occupation=:occupation WHERE id=:parentId`,
      { ...person, parentId },
    );
  }
}

async function commitPlans(connection: PoolConnection, plans: DmcPlan[], actorUserId: number, reason: string, termId: number, academicYearId: number) {
  const importedOn = bangkokNow().date;
  const placeholderHash = hashPassword(randomBytes(32).toString("hex"));
  for (const plan of plans) {
    if (plan.action === "skip") continue;
    const { refs, row } = plan;
    let studentId = plan.studentId;
    if (!studentId) {
      const [result] = await connection.execute(
        `INSERT INTO students
          (student_code,citizen_id,prefix,firstname,lastname,class_level,room,advisor_id,status,
           current_status_code,admission_date,admission_academic_year_id,gender,birth_date,blood_type,
           religion_id,nationality_id,ethnicity_id,disadvantage_status)
         VALUES
          (:studentCode,:citizenId,:prefix,:firstname,:lastname,:classLevel,:room,:advisorId,'กำลังศึกษา',
           'studying',:importedOn,:academicYearId,:gender,:birthDate,:bloodType,
           :religionId,:nationalityId,:ethnicityId,:disadvantageStatus)`,
        { ...refs, ...row, academicYearId, advisorId: plan.advisorId, importedOn },
      );
      studentId = Number((result as { insertId: number }).insertId);
      await connection.execute(
        `INSERT INTO student_status_history
          (student_id,academic_year_id,old_status_code,new_status_code,changed_on,reason,actor_user_id)
         VALUES(:studentId,:academicYearId,NULL,'studying',:importedOn,:reason,:actorUserId)`,
        { academicYearId, actorUserId, importedOn, reason, studentId },
      );
    } else {
      await connection.execute(
        `UPDATE students SET citizen_id=:citizenId,prefix=:prefix,firstname=:firstname,lastname=:lastname,
          class_level=:classLevel,room=:room,advisor_id=:advisorId,status='กำลังศึกษา',current_status_code='studying',
          deleted_at=NULL,gender=:gender,birth_date=:birthDate,blood_type=:bloodType,
          religion_id=:religionId,nationality_id=:nationalityId,ethnicity_id=:ethnicityId,
          disadvantage_status=:disadvantageStatus WHERE id=:studentId`,
        { ...refs, ...row, advisorId: plan.advisorId, studentId },
      );
      if (plan.previousStatusCode !== "studying") {
        await connection.execute(
          `INSERT INTO student_status_history
            (student_id,academic_year_id,old_status_code,new_status_code,changed_on,reason,actor_user_id)
           VALUES(:studentId,:academicYearId,:oldStatus,'studying',:importedOn,:reason,:actorUserId)`,
          { academicYearId, actorUserId, importedOn, oldStatus: plan.previousStatusCode, reason, studentId },
        );
      }
    }
    await reopenStudentEnrollment(connection, studentId, academicYearId, plan.classroomId, plan.studentNumber);
    await connection.execute(
      `INSERT INTO student_accounts(student_id,username,password_hash,force_password_change,locked_at)
       VALUES(:studentId,:studentCode,:passwordHash,FALSE,NULL)
       ON DUPLICATE KEY UPDATE username=VALUES(username),
        session_version=session_version+IF(:refreshSession,1,0)`,
      {
        passwordHash: placeholderHash,
        refreshSession: plan.birthDateChanged || plan.previousStatusCode !== "studying",
        studentCode: row.studentCode,
        studentId,
      },
    );
    if (refs.provinceId && refs.districtId && refs.subdistrictId) {
      await connection.execute(
        `INSERT INTO student_addresses
          (student_id,address_type,house_no,moo,road,subdistrict_id,district_id,province_id,zipcode)
         VALUES(:studentId,'ตามทะเบียนบ้าน',:houseNo,:moo,:road,:subdistrictId,:districtId,:provinceId,:zipcode)
         ON DUPLICATE KEY UPDATE house_no=VALUES(house_no),
          moo=VALUES(moo),road=VALUES(road),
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
    { actorUserId, newValues: auditJson({ created: plans.filter((plan) => plan.action === "create").length, moved: plans.filter((plan) => plan.moved).length, skipped: plans.filter((plan) => plan.action === "skip").length, total: plans.length, fields: ["identity", "enrollment", "citizenId", "birthDate", "address", "parents", "weightKg", "heightCm", "disadvantageStatus"] }), reason },
  );
  const created = plans.filter((plan) => plan.action === "create").length;
  const skipped = plans.filter((plan) => plan.action === "skip").length;
  return { created, moved: plans.filter((plan) => plan.moved).length, skipped, total: plans.length, updated: plans.length - created - skipped };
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
      const created = result.plans.filter((plan) => plan.action === "create").length;
      const skipped = result.plans.filter((plan) => plan.action === "skip").length;
      return {
        errors: result.errors,
        previewRows: result.previewRows,
        previewToken: result.errors.length ? undefined : createImportPreviewToken(previewSecret(), { actorUserId, csv: base64, kind: "dmc", reason }),
        reason,
        status: result.errors.length ? "error" : "preview",
        summary: {
          created,
          moved: result.plans.filter((plan) => plan.moved).length,
          skipped,
          total: result.previewRows.length,
          updated: result.previewRows.length - created - skipped,
        },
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
    const result = await planDmcImport(connection, parsed.rows, true, true);
    if (result.errors.length) {
      await connection.rollback();
      transactionStarted = false;
      return { errors: result.errors, previewRows: result.previewRows, reason, status: "error" };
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
