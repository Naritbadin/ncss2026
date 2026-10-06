"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { parseCsv, readCsvFormData, type CsvRow } from "@/lib/csv";
import { db } from "@/lib/db";
import { createImportPreviewToken, verifyImportPreviewToken } from "@/lib/import-preview-token";
import { importErrorMessage } from "@/lib/import-error-message";
import { staffImportColumns, studentImportColumns } from "@/lib/import-columns";
import { hashPassword } from "@/lib/password";
import { bangkokNow, normalizeDateInput } from "@/lib/school-time";
import { reopenStudentEnrollment } from "@/lib/student-lifecycle-enrollment";
import type { StaffSystemRole } from "@/lib/staff-role";
import { traineePlacementDatesForRole } from "@/lib/trainee-access";

export type ImportKind = "staff" | "students";
export type ImportIssue = { message: string; row?: number };
export type ImportPreviewRow = {
  action: "create" | "update";
  detail: string;
  key: string;
  row: number;
};
export type ImportWorkflowState = {
  errors: ImportIssue[];
  kind?: ImportKind;
  previewToken?: string;
  previewRows: ImportPreviewRow[];
  reason?: string;
  status: "idle" | "preview" | "success" | "error";
  summary?: {
    created: number;
    skipped: number;
    total: number;
    updated: number;
  };
};

type StudentImportRow = {
  admissionDate: string | null;
  birthDate: string | null;
  bloodType: string | null;
  citizenId: string | null;
  classroomName: string;
  email: string | null;
  familyMonthlyIncome: number | null;
  firstname: string;
  firstnameEn: string | null;
  gender: "F" | "M" | null;
  lastname: string;
  lastnameEn: string | null;
  lineId: string | null;
  nickname: string | null;
  olderBrotherCount: number | null;
  olderSisterCount: number | null;
  parentsMaritalStatus: string | null;
  disadvantageStatus: string | null;
  prefix: string;
  prefixEn: string | null;
  previousSchoolName: string | null;
  primaryPhoneNumber: string | null;
  providedColumns: ReadonlySet<string>;
  row: number;
  siblingOrder: number | null;
  siblingsStudyingCount: number | null;
  studentCode: string;
  studentNumber: number;
  talent: string | null;
  youngerBrotherCount: number | null;
  youngerSisterCount: number | null;
};

type StaffImportRow = {
  academicStanding: string | null;
  appointedDate: string | null;
  birthDate: string | null;
  bloodType: string | null;
  childCount: number | null;
  citizenId: string | null;
  currentAddress: string | null;
  currentPositionAppointedDate: string | null;
  departmentName: string;
  educationGraduationDate: string | null;
  educationLevel: string | null;
  email: string | null;
  employeeCode: string;
  employmentType: string;
  facebookAccount: string | null;
  fatherName: string | null;
  firstname: string;
  gender: "F" | "M" | "X" | null;
  highestQualification: string | null;
  hireDate: string | null;
  houseNo: string | null;
  institutionName: string | null;
  lastname: string;
  lineId: string | null;
  major: string | null;
  maritalStatus: string | null;
  minor: string | null;
  motherName: string | null;
  nickname: string | null;
  personnelType: string | null;
  phoneNumber: string | null;
  positionName: string;
  positionNumber: string | null;
  prefix: string;
  providedColumns: ReadonlySet<string>;
  role: "admin" | "teacher" | "executive" | "trainee";
  row: number;
  salary: number | null;
  schoolStartDate: string | null;
  spouseName: string | null;
  spouseOccupation: string | null;
  teacherLicenseExpiresOn: string | null;
  teacherLicenseNo: string | null;
  trainingEndsOn: string | null;
  trainingStartsOn: string | null;
  username: string;
};

type StudentPlan = {
  classroom: RowDataPacket;
  currentStatusCode: string | null;
  existingStudentId: number;
  prefixId: number | null;
  row: StudentImportRow;
};

type StaffPlan = {
  currentEmploymentStatus: string | null;
  currentRole: StaffSystemRole | null;
  departmentId: number | null;
  existingUserId: number;
  position: { id: number; name: string };
  prefixId: number | null;
  restoresActiveStatus: boolean;
  row: StaffImportRow;
};

const maxRows = 2000;
const maxCsvLength = 1_000_000;
const studentColumns = new Set<string>(studentImportColumns);
const staffColumns = new Set<string>(staffImportColumns);
const employmentTypes = new Set([
  "civil_servant", "government_employee", "permanent_employee", "temporary_employee", "contractor", "other",
]);

function emptyState(): ImportWorkflowState {
  return { errors: [], previewRows: [], status: "idle" };
}

function importPreviewSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required");
  return secret;
}

function required(value: string | undefined, row: number, label: string, errors: ImportIssue[]) {
  const text = String(value ?? "").trim();
  if (!text) errors.push({ row, message: `แถวที่ ${row}: กรุณาระบุ${label}` });
  return text;
}

function optionalText(
  item: CsvRow,
  key: string,
  row: number,
  label: string,
  maxLength: number,
  errors: ImportIssue[],
) {
  const value = String(item[key] ?? "").trim();
  if (value.length > maxLength) errors.push({ row, message: `แถวที่ ${row}: ${label}ยาวเกิน ${maxLength} ตัวอักษร` });
  return value || null;
}

function optionalDate(item: CsvRow, key: string, row: number, label: string, errors: ImportIssue[]) {
  const value = String(item[key] ?? "").trim();
  if (!value) return null;
  const normalized = normalizeDateInput(value);
  const date = normalized ? new Date(`${normalized}T00:00:00.000Z`) : null;
  if (!normalized || Number.isNaN(date?.getTime()) || date?.toISOString().slice(0, 10) !== normalized) {
    errors.push({ row, message: `แถวที่ ${row}: ${label}ต้องเป็น YYYY-MM-DD และเป็นวันที่จริง` });
    return null;
  }
  return normalized;
}

function optionalInteger(
  item: CsvRow,
  key: string,
  row: number,
  label: string,
  max: number,
  errors: ImportIssue[],
) {
  const value = String(item[key] ?? "").trim();
  if (!value) return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > max) {
    errors.push({ row, message: `แถวที่ ${row}: ${label}ต้องเป็นจำนวนเต็ม 0-${max}` });
    return null;
  }
  return number;
}

function optionalMoney(item: CsvRow, key: string, row: number, label: string, errors: ImportIssue[]) {
  const value = String(item[key] ?? "").trim();
  if (!value) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 99_999_999.99) {
    errors.push({ row, message: `แถวที่ ${row}: ${label}ต้องเป็นตัวเลขตั้งแต่ 0 ถึง 99,999,999.99` });
    return null;
  }
  return number;
}

function optionalCitizenId(item: CsvRow, row: number, errors: ImportIssue[]) {
  const value = String(item.citizen_id ?? "").trim();
  if (value && !/^\d{13}$/.test(value)) {
    errors.push({ row, message: `แถวที่ ${row}: เลขประจำตัวประชาชนต้องเป็นตัวเลข 13 หลัก` });
  }
  return value || null;
}

function optionalEmail(item: CsvRow, row: number, errors: ImportIssue[]) {
  const value = optionalText(item, "email", row, "E-mail", 120, errors);
  if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    errors.push({ row, message: `แถวที่ ${row}: รูปแบบ E-mail ไม่ถูกต้อง` });
  }
  return value;
}

function optionalPhone(item: CsvRow, key: string, row: number, label: string, errors: ImportIssue[]) {
  const value = optionalText(item, key, row, label, 20, errors);
  if (!value) return null;
  const digitCount = value.replace(/\D/g, "").length;
  if (digitCount < 6 || !/^\+?[0-9().\s-]+$/.test(value)) {
    errors.push({ row, message: `แถวที่ ${row}: รูปแบบ${label}ไม่ถูกต้อง` });
  }
  return value;
}

function validateColumns(columns: ReadonlySet<string>, allowed: ReadonlySet<string>, errors: ImportIssue[]) {
  for (const column of columns) {
    if (!allowed.has(column)) {
      errors.push({ message: column === "password"
        ? "ไม่รองรับคอลัมน์ password ใน CSV เพื่อป้องกันรหัสผ่านรั่วไหล กรุณาตั้งรหัสผ่านจากเมนูผู้ดูแลระบบ"
        : `ไม่รู้จักคอลัมน์ ${column} กรุณาตรวจชื่อหัวตารางหรือดาวน์โหลด Template ใหม่` });
    }
  }
}

function validateCsvSize(csv: string) {
  if (!csv.trim()) return [{ message: "กรุณาเลือกไฟล์ CSV หรือวางข้อมูล CSV ก่อน" }];
  if (csv.length > maxCsvLength) return [{ message: "ไฟล์ CSV มีขนาดใหญ่เกินไป กรุณาแบ่งไฟล์ให้น้อยกว่า 1 MB" }];
  return [];
}

function parseRows(csv: string) {
  const rows = parseCsv(csv);
  if (!rows.length) throw new Error("ไม่พบแถวข้อมูล กรุณาตรวจสอบไฟล์ CSV");
  if (rows.length > maxRows) throw new Error(`ไฟล์มี ${rows.length} แถว เกินขีดจำกัด ${maxRows} แถวต่อครั้ง`);
  return { columns: new Set(Object.keys(rows[0])), rows };
}

async function activeYearId(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  lockRows = false,
) {
  const [years] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1 ${lockRows ? "FOR UPDATE" : ""}`,
  );
  const id = Number(years[0]?.id);
  if (!id) throw new Error("ยังไม่มีปีการศึกษาที่ใช้งานอยู่ กรุณาตั้งค่าปีการศึกษาก่อนนำเข้า");
  return id;
}

function normalizeStudentRows(csv: string) {
  const { columns, rows: parsed } = parseRows(csv);
  const errors: ImportIssue[] = [];
  validateColumns(columns, studentColumns, errors);
  const rows = parsed.map((item, index) => {
    const row = index + 2;
    const studentCode = required(item.student_code, row, "รหัสนักเรียน", errors);
    const prefix = required(item.prefix, row, "คำนำหน้า", errors);
    const firstname = required(item.firstname, row, "ชื่อ", errors);
    const lastname = required(item.lastname, row, "นามสกุล", errors);
    const classroomName = required(item.classroom_name, row, "ห้องเรียน เช่น ม.1/1", errors);
    const studentNumberText = required(item.student_number, row, "เลขที่", errors);
    const studentNumber = Number(studentNumberText);

    if (studentNumberText && (!Number.isInteger(studentNumber) || studentNumber <= 0)) {
      errors.push({ row, message: `แถวที่ ${row}: เลขที่ต้องเป็นตัวเลขมากกว่า 0` });
    }
    if (studentCode.length > 15) errors.push({ row, message: `แถวที่ ${row}: รหัสนักเรียนยาวเกิน 15 ตัวอักษร` });
    if (prefix.length > 20) errors.push({ row, message: `แถวที่ ${row}: คำนำหน้ายาวเกิน 20 ตัวอักษร` });
    if (firstname.length > 100 || lastname.length > 100) {
      errors.push({ row, message: `แถวที่ ${row}: ชื่อหรือนามสกุลยาวเกิน 100 ตัวอักษร` });
    }
    const genderText = String(item.gender ?? "").trim().toUpperCase();
    if (genderText && !["M", "F"].includes(genderText)) {
      errors.push({ row, message: `แถวที่ ${row}: gender ต้องเป็น M หรือ F` });
    }

    return {
      admissionDate: optionalDate(item, "admission_date", row, "วันที่เข้าเรียน", errors),
      birthDate: optionalDate(item, "birth_date", row, "วันเกิด", errors),
      bloodType: optionalText(item, "blood_type", row, "กลุ่มเลือด", 5, errors),
      citizenId: optionalCitizenId(item, row, errors),
      classroomName,
      email: optionalEmail(item, row, errors),
      familyMonthlyIncome: optionalMoney(item, "family_monthly_income", row, "รายได้ครอบครัว", errors),
      firstname,
      firstnameEn: optionalText(item, "firstname_en", row, "ชื่อภาษาอังกฤษ", 100, errors),
      gender: (genderText || null) as StudentImportRow["gender"],
      lastname,
      lastnameEn: optionalText(item, "lastname_en", row, "นามสกุลภาษาอังกฤษ", 100, errors),
      lineId: optionalText(item, "line_id", row, "LINE ID", 80, errors),
      nickname: optionalText(item, "nickname", row, "ชื่อเล่น", 80, errors),
      olderBrotherCount: optionalInteger(item, "older_brother_count", row, "จำนวนพี่ชาย", 255, errors),
      olderSisterCount: optionalInteger(item, "older_sister_count", row, "จำนวนพี่สาว", 255, errors),
      parentsMaritalStatus: optionalText(item, "parents_marital_status", row, "สถานภาพบิดามารดา", 80, errors),
      disadvantageStatus: optionalText(item, "disadvantage_status", row, "ความด้อยโอกาส", 255, errors),
      prefix,
      prefixEn: optionalText(item, "prefix_en", row, "คำนำหน้าภาษาอังกฤษ", 20, errors),
      previousSchoolName: optionalText(item, "previous_school_name", row, "โรงเรียนเดิม", 200, errors),
      primaryPhoneNumber: optionalPhone(item, "primary_phone_number", row, "เบอร์นักเรียน", errors),
      providedColumns: columns,
      row,
      siblingOrder: optionalInteger(item, "sibling_order", row, "เป็นบุตรลำดับที่", 255, errors),
      siblingsStudyingCount: optionalInteger(item, "siblings_studying_count", row, "จำนวนพี่น้องที่ศึกษาอยู่", 255, errors),
      studentCode,
      studentNumber,
      talent: optionalText(item, "talent", row, "ความสามารถพิเศษ", 255, errors),
      youngerBrotherCount: optionalInteger(item, "younger_brother_count", row, "จำนวนน้องชาย", 255, errors),
      youngerSisterCount: optionalInteger(item, "younger_sister_count", row, "จำนวนน้องสาว", 255, errors),
    };
  });

  const seenCodes = new Set<string>();
  const seenCitizenIds = new Set<string>();
  const seenClassNumbers = new Set<string>();
  for (const row of rows) {
    if (row.studentCode) {
      if (seenCodes.has(row.studentCode)) errors.push({ row: row.row, message: `แถวที่ ${row.row}: รหัสนักเรียนซ้ำในไฟล์เดียวกัน` });
      seenCodes.add(row.studentCode);
    }
    if (row.citizenId) {
      if (seenCitizenIds.has(row.citizenId)) errors.push({ row: row.row, message: `แถวที่ ${row.row}: เลขประจำตัวประชาชนซ้ำในไฟล์เดียวกัน` });
      seenCitizenIds.add(row.citizenId);
    }
    if (row.classroomName && Number.isInteger(row.studentNumber)) {
      const key = `${row.classroomName}:${row.studentNumber}`;
      if (seenClassNumbers.has(key)) errors.push({ row: row.row, message: `แถวที่ ${row.row}: ห้อง ${row.classroomName} มีเลขที่ ${row.studentNumber} ซ้ำในไฟล์เดียวกัน` });
      seenClassNumbers.add(key);
    }
  }

  return { errors, rows };
}

async function planStudentImport(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  csv: string,
  lockRows = false,
) {
  const { errors, rows } = normalizeStudentRows(csv);
  if (errors.length) return { errors, plans: [] as StudentPlan[], previewRows: [] as ImportPreviewRow[] };

  const yearId = await activeYearId(connection, lockRows);
  const plans: StudentPlan[] = [];
  const previewRows: ImportPreviewRow[] = [];
  const [classrooms] = await connection.execute<RowDataPacket[]>(
    `SELECT id,class_level,room,name FROM classrooms
     WHERE academic_year_id=:yearId ${lockRows ? "FOR UPDATE" : ""}`,
    { yearId },
  );
  const classroomByName = new Map(classrooms.map((classroom) => [String(classroom.name), classroom]));
  const studentCodes = rows.map((row) => row.studentCode);
  const [existingStudents] = await connection.query<RowDataPacket[]>(
    `SELECT id,student_code,current_status_code,status,deleted_at FROM students
     WHERE student_code IN (?) ${lockRows ? "FOR UPDATE" : ""}`,
    [studentCodes],
  );
  const studentByCode = new Map(existingStudents.map((student) => [String(student.student_code), student]));
  const prefixIdByName = await importPrefixIds(connection, "student");
  const citizenIds = rows.flatMap((row) => row.citizenId ? [row.citizenId] : []);
  const [citizenOwners] = citizenIds.length
    ? await connection.query<RowDataPacket[]>(
        `SELECT citizen_id,student_code FROM students WHERE citizen_id IN (?) ${lockRows ? "FOR UPDATE" : ""}`,
        [citizenIds],
      )
    : [[] as RowDataPacket[], []];
  const citizenOwnerById = new Map(citizenOwners.map((student) => [String(student.citizen_id), String(student.student_code)]));
  const classroomIds = [...new Set(classrooms.map((classroom) => Number(classroom.id)))];
  const studentNumbers = [...new Set(rows.map((row) => row.studentNumber))];
  const [usedNumbers] = classroomIds.length && studentNumbers.length
    ? await connection.query<RowDataPacket[]>(
        `SELECT se.classroom_id,se.student_number,s.student_code
         FROM student_enrollments se
         INNER JOIN students s ON s.id=se.student_id
         WHERE se.academic_year_id=?
          AND se.status='กำลังศึกษา'
          AND se.classroom_id IN (?)
          AND se.student_number IN (?)
         ${lockRows ? "FOR UPDATE" : ""}`,
        [yearId, classroomIds, studentNumbers],
      )
    : [[] as RowDataPacket[], []];
  const usedNumberByClassroom = new Map(
    usedNumbers.map((item) => [
      `${Number(item.classroom_id)}:${Number(item.student_number)}`,
      String(item.student_code),
    ]),
  );

  for (const row of rows) {
    if (row.citizenId && citizenOwnerById.has(row.citizenId) && citizenOwnerById.get(row.citizenId) !== row.studentCode) {
      errors.push({ row: row.row, message: `แถวที่ ${row.row}: เลขประจำตัวประชาชนซ้ำกับนักเรียนรหัสอื่น กรุณาตรวจสอบรหัสนักเรียนและเลขบัตรก่อนนำเข้า` });
      continue;
    }
    const classroom = classroomByName.get(row.classroomName);
    if (!classroom) {
      errors.push({ row: row.row, message: `แถวที่ ${row.row}: ไม่พบห้อง ${row.classroomName} ในปีการศึกษาปัจจุบัน` });
      continue;
    }

    const existingStudent = studentByCode.get(row.studentCode);
    const existingStudentId = Number(existingStudent?.id);
    const existingStatusCode = existingStudent?.current_status_code
      ? String(existingStudent.current_status_code)
      : (String(existingStudent?.status) === "กำลังศึกษา" ? "studying" : "inactive");
    if (existingStudentId && (existingStudent?.deleted_at || existingStatusCode !== "studying")) {
      errors.push({
        row: row.row,
        message: `แถวที่ ${row.row}: นักเรียนรหัส ${row.studentCode} มีสถานะ ${String(existingStudent?.status ?? existingStatusCode)} กรุณาคืนสถานะผ่านเมนูวงจรชีวิตก่อนจัดเข้าห้อง`,
      });
      continue;
    }
    const duplicateStudentCode = usedNumberByClassroom.get(
      `${Number(classroom.id)}:${row.studentNumber}`,
    );
    if (duplicateStudentCode && duplicateStudentCode !== row.studentCode) {
      errors.push({
        row: row.row,
        message: `แถวที่ ${row.row}: เลขที่ ${row.studentNumber} ในห้อง ${row.classroomName} ถูกใช้แล้วโดยรหัส ${duplicateStudentCode}`,
      });
      continue;
    }

    plans.push({
      classroom,
      currentStatusCode: existingStudent ? existingStatusCode : null,
      existingStudentId,
      prefixId: prefixIdByName.get(row.prefix) ?? null,
      row,
    });
    previewRows.push({
      action: existingStudentId ? "update" : "create",
      detail: `${row.prefix}${row.firstname} ${row.lastname} · ${row.classroomName} เลขที่ ${row.studentNumber}`,
      key: row.studentCode,
      row: row.row,
    });
  }

  return { errors, plans, previewRows };
}

function normalizeStaffRows(csv: string) {
  const { columns, rows: parsed } = parseRows(csv);
  const errors: ImportIssue[] = [];
  validateColumns(columns, staffColumns, errors);
  const rows = parsed.map((item, index) => {
    const row = index + 2;
    const username = required(item.username, row, "ชื่อผู้ใช้", errors);
    const employeeCode = (item.employee_code || username).trim();
    const role = (item.role || "teacher").trim();
    const prefix = required(item.prefix, row, "คำนำหน้า", errors);
    const firstname = required(item.firstname, row, "ชื่อ", errors);
    const lastname = required(item.lastname, row, "นามสกุล", errors);
    const employmentType = (item.employment_type ?? "civil_servant").trim() || "civil_servant";
    const genderText = String(item.gender ?? "").trim().toUpperCase();
    const positionName = optionalText(item, "position_name", row, "ตำแหน่ง", 100, errors) ?? "ครู";
    const trainingStartsOn = optionalDate(item, "training_starts_on", row, "วันเริ่มฝึกสอน", errors);
    const trainingEndsOn = optionalDate(item, "training_ends_on", row, "วันสิ้นสุดฝึกสอน", errors);

    if (!["admin", "teacher", "executive", "trainee"].includes(role)) {
      errors.push({ row, message: `แถวที่ ${row}: role ต้องเป็น admin, teacher, executive หรือ trainee เท่านั้น` });
    }
    if (!employmentTypes.has(employmentType)) {
      errors.push({ row, message: `แถวที่ ${row}: employment_type ไม่อยู่ในรายการที่รองรับ` });
    }
    if (genderText && !["M", "F", "X"].includes(genderText)) {
      errors.push({ row, message: `แถวที่ ${row}: gender ต้องเป็น M, F หรือ X` });
    }
    if (!/^[a-z0-9._-]{3,50}$/.test(username) || employeeCode.length > 30) {
      errors.push({ row, message: `แถวที่ ${row}: username หรือ employee_code ยาวเกินกำหนด` });
    }
    if (prefix.length > 20 || firstname.length > 100 || lastname.length > 100) {
      errors.push({ row, message: `แถวที่ ${row}: คำนำหน้า ชื่อ หรือนามสกุลยาวเกินกำหนด` });
    }
    if (role === "trainee" && (!trainingStartsOn || !trainingEndsOn || trainingStartsOn > trainingEndsOn)) {
      errors.push({ row, message: `แถวที่ ${row}: นักศึกษาฝึกสอนต้องมีวันเริ่มและวันสิ้นสุดฝึกสอนที่ถูกต้อง` });
    }
    if (role === "trainee" && employmentType !== "temporary_employee") {
      errors.push({ row, message: `แถวที่ ${row}: นักศึกษาฝึกสอนต้องใช้ employment_type เป็น temporary_employee` });
    }
    if ((role === "trainee") !== (positionName === "นักศึกษาฝึกสอน")) {
      errors.push({ row, message: `แถวที่ ${row}: role trainee ต้องใช้ตำแหน่ง นักศึกษาฝึกสอน และตำแหน่งนี้ใช้กับ role อื่นไม่ได้` });
    }

    return {
      academicStanding: optionalText(item, "academic_standing", row, "ระดับวิทยฐานะ", 120, errors),
      appointedDate: optionalDate(item, "appointed_date", row, "วันบรรจุแต่งตั้ง", errors),
      birthDate: optionalDate(item, "birth_date", row, "วันเกิด", errors),
      bloodType: optionalText(item, "blood_type", row, "กลุ่มเลือด", 5, errors),
      childCount: optionalInteger(item, "child_count", row, "จำนวนบุตร", 255, errors),
      citizenId: optionalCitizenId(item, row, errors),
      currentAddress: optionalText(item, "current_address", row, "ที่อยู่ปัจจุบัน", 2000, errors),
      currentPositionAppointedDate: optionalDate(item, "current_position_appointed_date", row, "วันที่ได้รับแต่งตั้งตำแหน่งปัจจุบัน", errors),
      departmentName: optionalText(item, "department_name", row, "กลุ่มสาระ", 120, errors) ?? "",
      educationGraduationDate: optionalDate(item, "education_graduation_date", row, "วันที่สำเร็จการศึกษา", errors),
      educationLevel: optionalText(item, "education_level", row, "ระดับการศึกษา", 120, errors),
      email: optionalEmail(item, row, errors),
      employeeCode,
      employmentType,
      facebookAccount: optionalText(item, "facebook_account", row, "บัญชี Facebook", 150, errors),
      fatherName: optionalText(item, "father_name", row, "ชื่อบิดา", 150, errors),
      firstname,
      gender: (genderText || null) as StaffImportRow["gender"],
      highestQualification: optionalText(item, "highest_qualification", row, "วุฒิการศึกษาสูงสุด", 150, errors),
      hireDate: optionalDate(item, "hire_date", row, "วันที่เริ่มงาน", errors),
      houseNo: optionalText(item, "house_no", row, "บ้านเลขที่", 50, errors),
      institutionName: optionalText(item, "institution_name", row, "ชื่อสถาบัน", 200, errors),
      lastname,
      lineId: optionalText(item, "line_id", row, "LINE ID", 80, errors),
      major: optionalText(item, "major", row, "วิชาเอก", 150, errors),
      maritalStatus: optionalText(item, "marital_status", row, "สถานภาพสมรส", 80, errors),
      minor: optionalText(item, "minor", row, "วิชาโท", 150, errors),
      motherName: optionalText(item, "mother_name", row, "ชื่อมารดา", 150, errors),
      nickname: optionalText(item, "nickname", row, "ชื่อเล่น", 80, errors),
      personnelType: optionalText(item, "personnel_type", row, "ประเภทบุคลากร", 80, errors),
      phoneNumber: optionalPhone(item, "phone_number", row, "เบอร์มือถือ", errors),
      positionName,
      positionNumber: optionalText(item, "position_number", row, "เลขประจำตำแหน่ง", 50, errors),
      prefix,
      providedColumns: columns,
      role: role as StaffImportRow["role"],
      row,
      salary: optionalMoney(item, "salary", row, "เงินเดือน", errors),
      schoolStartDate: optionalDate(item, "school_start_date", row, "วันเข้าทำงานที่นี่", errors),
      spouseName: optionalText(item, "spouse_name", row, "ชื่อคู่สมรส", 150, errors),
      spouseOccupation: optionalText(item, "spouse_occupation", row, "อาชีพคู่สมรส", 150, errors),
      teacherLicenseExpiresOn: optionalDate(item, "teacher_license_expires_on", row, "วันหมดอายุใบประกอบวิชาชีพ", errors),
      teacherLicenseNo: optionalText(item, "teacher_license_no", row, "เลขที่ใบประกอบวิชาชีพ", 50, errors),
      trainingEndsOn,
      trainingStartsOn,
      username,
    };
  });

  const seenUsernames = new Set<string>();
  const seenCodes = new Set<string>();
  const seenCitizenIds = new Set<string>();
  for (const row of rows) {
    if (row.username) {
      if (seenUsernames.has(row.username)) errors.push({ row: row.row, message: `แถวที่ ${row.row}: username ซ้ำในไฟล์เดียวกัน` });
      seenUsernames.add(row.username);
    }
    if (row.employeeCode) {
      if (seenCodes.has(row.employeeCode)) errors.push({ row: row.row, message: `แถวที่ ${row.row}: employee_code ซ้ำในไฟล์เดียวกัน` });
      seenCodes.add(row.employeeCode);
    }
    if (row.citizenId) {
      if (seenCitizenIds.has(row.citizenId)) errors.push({ row: row.row, message: `แถวที่ ${row.row}: เลขประจำตัวประชาชนซ้ำในไฟล์เดียวกัน` });
      seenCitizenIds.add(row.citizenId);
    }
  }

  return { errors, rows };
}

async function importPrefixIds(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  personType: "staff" | "student",
) {
  const [prefixRows] = await connection.query<RowDataPacket[]>(
    `SELECT name_th,MIN(id) id FROM ref_prefixes
     WHERE is_active=TRUE AND person_type IN (?,'all')
     GROUP BY name_th HAVING COUNT(*)=1`,
    [personType],
  );
  return new Map(prefixRows.map((prefix) => [String(prefix.name_th), Number(prefix.id)]));
}

async function prepareStaffCatalogs(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  rows: StaffImportRow[],
  dryRun: boolean,
) {
  const positionGroups = new Map<string, string>();
  for (const row of rows) {
    const group = row.role === "executive" ? "executive" : row.role === "trainee" ? "temporary" : "teacher";
    if (!positionGroups.has(row.positionName) || group === "executive") {
      positionGroups.set(row.positionName, group);
    }
  }
  const positionNames = [...positionGroups.keys()];
  if (!dryRun && positionNames.length) {
    await connection.query(
      `INSERT IGNORE INTO staff_positions(name_th,position_group,sort_order) VALUES ?`,
      [[...positionGroups].map(([name, group]) => [name, group, 100])],
    );
  }
  const [positionRows] = positionNames.length
    ? await connection.query<RowDataPacket[]>(
        `SELECT id,name_th FROM staff_positions WHERE name_th IN (?)`,
        [positionNames],
      )
    : [[] as RowDataPacket[], []];
  const positionByName = new Map(
    positionRows.map((position) => [
      String(position.name_th),
      { id: Number(position.id), name: String(position.name_th) },
    ]),
  );
  if (dryRun) {
    for (const name of positionNames) {
      if (!positionByName.has(name)) positionByName.set(name, { id: 0, name });
    }
  } else {
    const missingPosition = positionNames.find((name) => !positionByName.has(name));
    if (missingPosition) throw new Error(`ไม่สามารถสร้างหรืออ่านตำแหน่ง ${missingPosition}`);
  }

  const departmentNames = [...new Set(rows.map((row) => row.departmentName).filter(Boolean))];
  if (!dryRun && departmentNames.length) {
    await connection.query(
      `INSERT IGNORE INTO staff_departments(name_th,sort_order) VALUES ?`,
      [departmentNames.map((name) => [name, 100])],
    );
  }
  const [departmentRows] = departmentNames.length
    ? await connection.query<RowDataPacket[]>(
        `SELECT id,name_th FROM staff_departments WHERE name_th IN (?)`,
        [departmentNames],
      )
    : [[] as RowDataPacket[], []];
  const departmentByName = new Map(
    departmentRows.map((department) => [String(department.name_th), Number(department.id)]),
  );
  if (dryRun) {
    for (const name of departmentNames) {
      if (!departmentByName.has(name)) departmentByName.set(name, 0);
    }
  }

  const prefixIdByName = await importPrefixIds(connection, "staff");

  return { departmentByName, positionByName, prefixIdByName };
}

async function planStaffImport(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  csv: string,
  dryRun: boolean,
) {
  const { errors, rows } = normalizeStaffRows(csv);
  if (errors.length) return { errors, plans: [] as StaffPlan[], previewRows: [] as ImportPreviewRow[] };

  const plans: StaffPlan[] = [];
  const previewRows: ImportPreviewRow[] = [];
  const usernames = rows.map((row) => row.username);
  const employeeCodes = rows.map((row) => row.employeeCode);
  const [existingRows] = await connection.query<RowDataPacket[]>(
    `SELECT u.id user_id,u.username,u.role current_role,u.deleted_at user_deleted_at,
            t.id teacher_id,t.employee_code,t.employment_status,t.deleted_at teacher_deleted_at
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     WHERE u.username IN (?) OR t.employee_code IN (?)
     ${dryRun ? "" : "FOR UPDATE"}`,
    [usernames, employeeCodes],
  );
  const userByUsername = new Map(existingRows.map((item) => [String(item.username), item]));
  const userByEmployeeCode = new Map(
    existingRows
      .filter((item) => item.employee_code)
      .map((item) => [String(item.employee_code), item]),
  );
  const citizenIds = rows.map((row) => row.citizenId).filter(Boolean);
  const [citizenOwners] = citizenIds.length
    ? await connection.query<RowDataPacket[]>(
        `SELECT user_id,citizen_id FROM teachers WHERE citizen_id IN (?) ${dryRun ? "" : "FOR UPDATE"}`,
        [citizenIds],
      )
    : [[] as RowDataPacket[], []];
  const userIdByCitizenId = new Map(citizenOwners.map((item) => [String(item.citizen_id), Number(item.user_id)]));
  const { departmentByName, positionByName, prefixIdByName } = await prepareStaffCatalogs(connection, rows, dryRun);
  const seenExistingUserIds = new Set<number>();

  for (const row of rows) {
    const usernameMatch = userByUsername.get(row.username);
    const employeeCodeMatch = userByEmployeeCode.get(row.employeeCode);
    const userIds = new Set(
      [usernameMatch, employeeCodeMatch]
        .map((item) => Number(item?.user_id))
        .filter(Boolean),
    );
    if (userIds.size > 1) {
      errors.push({ row: row.row, message: `แถวที่ ${row.row}: username และ employee_code ไปตรงกับคนละบัญชี กรุณาตรวจสอบก่อนนำเข้า` });
      continue;
    }

    const existing = usernameMatch ?? employeeCodeMatch;
    const existingUserId = Number(existing?.user_id);

    if (existingUserId) {
      if (seenExistingUserIds.has(existingUserId)) {
        errors.push({ row: row.row, message: `แถวที่ ${row.row}: หลายแถวตรงกับบัญชีบุคลากรเดียวกัน กรุณาตรวจสอบ username และ employee_code` });
        continue;
      }
      seenExistingUserIds.add(existingUserId);
    }

    if (row.citizenId && userIdByCitizenId.has(row.citizenId)
      && userIdByCitizenId.get(row.citizenId) !== existingUserId) {
      errors.push({ row: row.row, message: `แถวที่ ${row.row}: เลขประจำตัวประชาชนซ้ำกับบุคลากรอีกบัญชี กรุณาตรวจสอบก่อนนำเข้า` });
      continue;
    }

    const position = positionByName.get(row.positionName);
    if (!position) {
      errors.push({ row: row.row, message: `แถวที่ ${row.row}: ไม่พบตำแหน่ง ${row.positionName}` });
      continue;
    }
    const departmentId = row.departmentName ? (departmentByName.get(row.departmentName) ?? null) : null;

    plans.push({
      currentEmploymentStatus: existing ? String(existing.employment_status ?? "ปฏิบัติงาน") : null,
      currentRole: existing ? String(existing.current_role) as StaffSystemRole : null,
      departmentId,
      existingUserId,
      position,
      prefixId: prefixIdByName.get(row.prefix) ?? null,
      restoresActiveStatus: Boolean(existing?.user_deleted_at || existing?.teacher_deleted_at),
      row,
    });
    previewRows.push({
      action: existingUserId ? "update" : "create",
      detail: `${row.prefix}${row.firstname} ${row.lastname} · ${row.positionName}${row.departmentName ? ` · ${row.departmentName}` : ""}${existingUserId ? "" : " · ต้องตั้งรหัสผ่านหลังนำเข้า"}`,
      key: row.username,
      row: row.row,
    });
  }

  return { errors, plans, previewRows };
}

function stateFromError(kind: ImportKind | undefined, reason: string, error: unknown): ImportWorkflowState {
  const rawMessage = importErrorMessage(error);
  const message = rawMessage === "LAST_ADMIN_REQUIRED"
    ? "ไม่สามารถเปลี่ยนบทบาทผู้ดูแลระบบคนสุดท้ายได้ กรุณาเพิ่มผู้ดูแลระบบอีกคนก่อน"
    : rawMessage;
  return { errors: [{ message }], kind, previewRows: [], reason, status: "error" };
}

async function previewImport(
  kind: ImportKind,
  csv: string,
  reason: string,
  actorUserId: number,
): Promise<ImportWorkflowState> {
  const sizeErrors = validateCsvSize(csv);
  if (sizeErrors.length) return { errors: sizeErrors, kind, previewRows: [], reason, status: "error" };

  const connection = await db.getConnection();
  try {
    const result = kind === "students"
      ? await planStudentImport(connection, csv)
      : await planStaffImport(connection, csv, true);
    const created = result.previewRows.filter((row) => row.action === "create").length;
    const updated = result.previewRows.filter((row) => row.action === "update").length;
    return {
      errors: result.errors,
      kind,
      previewToken: result.errors.length
        ? undefined
        : createImportPreviewToken(importPreviewSecret(), { actorUserId, csv, kind, reason }),
      previewRows: result.previewRows.slice(0, 30),
      reason,
      status: result.errors.length ? "error" : "preview",
      summary: { created, skipped: 0, total: result.previewRows.length, updated },
    };
  } catch (error) {
    return stateFromError(kind, reason, error);
  } finally {
    connection.release();
  }
}

async function commitStudentImport(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  plans: StudentPlan[],
  adminId: number,
  reason: string,
) {
  const yearId = await activeYearId(connection, true);
  const created = plans.filter((plan) => !plan.existingStudentId).length;
  if (!plans.length) return { created: 0, skipped: 0, total: 0, updated: 0 };
  const importedOn = bangkokNow().date;
  const providedColumns = plans[0].row.providedColumns;
  const optionalUpdates = [
    ["citizen_id", "citizen_id"], ["prefix_en", "prefix_en"], ["firstname_en", "firstname_en"],
    ["lastname_en", "lastname_en"], ["nickname", "nickname"], ["gender", "gender"],
    ["birth_date", "birth_date"], ["blood_type", "blood_type"], ["admission_date", "admission_date"],
    ["previous_school_name", "previous_school_name"], ["primary_phone_number", "primary_phone_number"],
    ["email", "email"], ["line_id", "line_id"], ["talent", "talent"],
    ["older_brother_count", "older_brother_count"], ["younger_brother_count", "younger_brother_count"],
    ["older_sister_count", "older_sister_count"], ["younger_sister_count", "younger_sister_count"],
    ["siblings_studying_count", "siblings_studying_count"], ["sibling_order", "sibling_order"],
    ["family_monthly_income", "family_monthly_income"], ["parents_marital_status", "parents_marital_status"],
    ["disadvantage_status", "disadvantage_status"],
  ]
    .filter(([header]) => providedColumns.has(header))
    .map(([, column]) => `${column}=VALUES(${column})`)
    .join(",");
  const optionalUpdateSql = optionalUpdates ? `,${optionalUpdates}` : "";

  await connection.query(
    `INSERT INTO students
      (student_code,citizen_id,prefix_id,prefix,firstname,lastname,class_level,room,advisor_id,
       status,current_status_code,admission_academic_year_id,deleted_at,
       prefix_en,firstname_en,lastname_en,nickname,gender,birth_date,blood_type,admission_date,
       previous_school_name,primary_phone_number,email,line_id,talent,older_brother_count,
       younger_brother_count,older_sister_count,younger_sister_count,siblings_studying_count,
       sibling_order,family_monthly_income,parents_marital_status,disadvantage_status)
     VALUES ?
     ON DUPLICATE KEY UPDATE
      prefix_id=VALUES(prefix_id),prefix=VALUES(prefix),firstname=VALUES(firstname),
      lastname=VALUES(lastname),class_level=VALUES(class_level),room=VALUES(room),
      status='กำลังศึกษา',current_status_code='studying',
      graduation_date=IF(deleted_at IS NOT NULL,NULL,graduation_date),
      exit_reason=IF(deleted_at IS NOT NULL,NULL,exit_reason)
      ${optionalUpdateSql},deleted_at=NULL`,
    [plans.map(({ classroom, prefixId, row }) => [
      row.studentCode,
      row.citizenId,
      prefixId,
      row.prefix,
      row.firstname,
      row.lastname,
      classroom.class_level,
      classroom.room,
      adminId,
      "กำลังศึกษา",
      "studying",
      yearId,
      null,
      row.prefixEn,
      row.firstnameEn,
      row.lastnameEn,
      row.nickname,
      row.gender,
      row.birthDate,
      row.bloodType,
      row.admissionDate,
      row.previousSchoolName,
      row.primaryPhoneNumber,
      row.email,
      row.lineId,
      row.talent,
      row.olderBrotherCount,
      row.youngerBrotherCount,
      row.olderSisterCount,
      row.youngerSisterCount,
      row.siblingsStudyingCount,
      row.siblingOrder,
      row.familyMonthlyIncome,
      row.parentsMaritalStatus,
      row.disadvantageStatus,
    ])],
  );

  const studentCodes = plans.map((plan) => plan.row.studentCode);
  const [studentRows] = await connection.query<RowDataPacket[]>(
    `SELECT id,student_code FROM students WHERE student_code IN (?) FOR UPDATE`,
    [studentCodes],
  );
  const studentIdByCode = new Map(
    studentRows.map((student) => [String(student.student_code), Number(student.id)]),
  );
  if (studentIdByCode.size !== plans.length) throw new Error("ไม่สามารถอ่านนักเรียนหลังนำเข้าได้ครบทุกคน");

  const statusHistory = plans
    .filter((plan) => !plan.existingStudentId || plan.currentStatusCode !== "studying")
    .map((plan) => [
      studentIdByCode.get(plan.row.studentCode),
      yearId,
      plan.currentStatusCode,
      "studying",
      importedOn,
      reason,
      adminId,
    ]);
  if (statusHistory.length) {
    await connection.query(
      `INSERT INTO student_status_history
        (student_id,academic_year_id,old_status_code,new_status_code,changed_on,reason,actor_user_id)
       VALUES ?`,
      [statusHistory],
    );
  }

  for (const { classroom, row } of plans) {
    const studentId = studentIdByCode.get(row.studentCode)!;
    await reopenStudentEnrollment(
      connection,
      studentId,
      yearId,
      Number(classroom.id),
      row.studentNumber,
    );
  }

  const studentIds = [...studentIdByCode.values()];
  const placeholderHash = hashPassword(randomBytes(32).toString("hex"));
  await connection.query(
    `INSERT INTO student_accounts
      (student_id,username,password_hash,force_password_change,locked_at)
     SELECT id,TRIM(student_code),?,FALSE,NULL FROM students WHERE id IN (?)
     ON DUPLICATE KEY UPDATE username=VALUES(username),locked_at=NULL,
      session_version=session_version+1`,
    [placeholderHash, studentIds],
  );

  return { created, skipped: 0, total: plans.length, updated: plans.length - created };
}

async function commitStaffImport(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  plans: StaffPlan[],
  generatedPasswordHashes: Map<number, string>,
  adminId: number,
  reason: string,
) {
  const created = plans.filter((plan) => !plan.existingUserId).length;
  if (!plans.length) return { created: 0, skipped: 0, total: 0, updated: 0 };

  const [adminRows] = await connection.execute<RowDataPacket[]>(
    `SELECT u.id
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
     WHERE u.role='admin' AND u.deleted_at IS NULL
      AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
     FOR UPDATE`,
  );
  const resultingAdminIds = new Set(adminRows.map((row) => Number(row.id)));
  let newAdminCount = 0;
  for (const plan of plans) {
    if (plan.existingUserId) {
      const willBeActive = plan.restoresActiveStatus || plan.currentEmploymentStatus === "ปฏิบัติงาน";
      if (plan.currentRole === "admin" && (plan.row.role !== "admin" || !willBeActive)) {
        resultingAdminIds.delete(plan.existingUserId);
      }
      if (plan.row.role === "admin" && willBeActive) resultingAdminIds.add(plan.existingUserId);
    } else if (plan.row.role === "admin") {
      newAdminCount += 1;
    }
  }
  if (resultingAdminIds.size + newAdminCount < 1) throw new Error("LAST_ADMIN_REQUIRED");

  const existingPlans = plans.filter((plan) => plan.existingUserId);
  if (existingPlans.length) {
    await connection.query(
      `INSERT INTO users(id,username,password_hash,prefix,firstname,lastname,role,deleted_at)
       VALUES ?
       ON DUPLICATE KEY UPDATE
        session_version=session_version+IF(role<>VALUES(role) OR deleted_at IS NOT NULL,1,0),
        username=VALUES(username),prefix=VALUES(prefix),firstname=VALUES(firstname),
        lastname=VALUES(lastname),role=VALUES(role),deleted_at=NULL`,
      [existingPlans.map(({ existingUserId, row }) => [
        existingUserId,
        row.username,
        "",
        row.prefix,
        row.firstname,
        row.lastname,
        row.role,
        null,
      ])],
    );
  }

  const newPlans = plans.filter((plan) => !plan.existingUserId);
  if (newPlans.length) {
    await connection.query(
      `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role) VALUES ?`,
      [newPlans.map(({ row }) => [
        row.username,
        generatedPasswordHashes.get(row.row),
        row.prefix,
        row.firstname,
        row.lastname,
        row.role,
      ])],
    );
  }

  const usernames = plans.map((plan) => plan.row.username);
  const [userRows] = await connection.query<RowDataPacket[]>(
    `SELECT id,username FROM users WHERE username IN (?) FOR UPDATE`,
    [usernames],
  );
  const userIdByUsername = new Map(userRows.map((user) => [String(user.username), Number(user.id)]));
  if (userIdByUsername.size !== plans.length) throw new Error("ไม่สามารถอ่านบัญชีบุคลากรหลังนำเข้าได้ครบทุกคน");
  const restoredUserIds = plans
    .filter((plan) => plan.restoresActiveStatus)
    .map((plan) => userIdByUsername.get(plan.row.username))
    .filter((userId): userId is number => Boolean(userId));
  if (restoredUserIds.length) {
    await connection.query(
      `UPDATE teachers
       SET employment_status='ปฏิบัติงาน',retire_date=NULL
       WHERE user_id IN (?)`,
      [restoredUserIds],
    );
  }

  const providedColumns = plans[0].row.providedColumns;
  const optionalUpdates = [
    ["citizen_id", "citizen_id"], ["nickname", "nickname"], ["birth_date", "birth_date"],
    ["gender", "gender"], ["blood_type", "blood_type"], ["phone_number", "phone_number"],
    ["email", "email"], ["line_id", "line_id"], ["hire_date", "hire_date"],
    ["position_number", "position_number"], ["personnel_type", "personnel_type"],
    ["academic_standing", "academic_standing"], ["appointed_date", "appointed_date"],
    ["school_start_date", "school_start_date"],
    ["current_position_appointed_date", "current_position_appointed_date"], ["salary", "salary"],
    ["teacher_license_no", "teacher_license_no"],
    ["teacher_license_expires_on", "teacher_license_expires_on"],
    ["education_level", "education_level"], ["highest_qualification", "highest_qualification"],
    ["major", "major"], ["minor", "minor"], ["institution_name", "institution_name"],
    ["education_graduation_date", "education_graduation_date"], ["current_address", "current_address"],
    ["house_no", "house_no"], ["facebook_account", "facebook_account"],
    ["marital_status", "marital_status"], ["spouse_name", "spouse_name"],
    ["spouse_occupation", "spouse_occupation"], ["child_count", "child_count"],
    ["father_name", "father_name"], ["mother_name", "mother_name"],
  ]
    .filter(([header]) => providedColumns.has(header))
    .map(([, column]) => `${column}=VALUES(${column})`)
    .join(",");
  const optionalUpdateSql = optionalUpdates ? `,${optionalUpdates}` : "";

  await connection.query(
    `INSERT INTO teachers
      (user_id,employee_code,citizen_id,prefix_id,prefix,firstname,lastname,position_id,position_name,
       primary_department_id,employment_type,employment_status,phone_number,email,line_id,nickname,
       birth_date,gender,hire_date,training_starts_on,training_ends_on,position_number,personnel_type,academic_standing,appointed_date,
       school_start_date,current_position_appointed_date,salary,teacher_license_no,
       teacher_license_expires_on,education_level,highest_qualification,major,minor,institution_name,
       education_graduation_date,current_address,house_no,facebook_account,marital_status,spouse_name,
       spouse_occupation,child_count,father_name,mother_name,deleted_at)
     VALUES ?
     ON DUPLICATE KEY UPDATE
      employee_code=VALUES(employee_code),prefix_id=VALUES(prefix_id),prefix=VALUES(prefix),firstname=VALUES(firstname),
      lastname=VALUES(lastname),position_id=VALUES(position_id),position_name=VALUES(position_name),
      primary_department_id=VALUES(primary_department_id),employment_type=VALUES(employment_type),
      employment_status=IF(deleted_at IS NOT NULL,'ปฏิบัติงาน',employment_status),
      training_starts_on=VALUES(training_starts_on),training_ends_on=VALUES(training_ends_on)
      ${optionalUpdateSql},deleted_at=NULL`,
    [plans.map(({ departmentId, position, prefixId, row }) => {
      const placement = traineePlacementDatesForRole(
        row.role,
        row.trainingStartsOn,
        row.trainingEndsOn,
      );
      return [
      userIdByUsername.get(row.username),
      row.employeeCode,
      row.citizenId,
      prefixId,
      row.prefix,
      row.firstname,
      row.lastname,
      position.id,
      position.name,
      departmentId || null,
      row.employmentType,
      "ปฏิบัติงาน",
      row.phoneNumber,
      row.email,
      row.lineId,
      row.nickname,
      row.birthDate,
      row.gender,
      row.hireDate,
      placement.startsOn,
      placement.endsOn,
      row.positionNumber,
      row.personnelType,
      row.academicStanding,
      row.appointedDate,
      row.schoolStartDate,
      row.currentPositionAppointedDate,
      row.salary,
      row.teacherLicenseNo,
      row.teacherLicenseExpiresOn,
      row.educationLevel,
      row.highestQualification,
      row.major,
      row.minor,
      row.institutionName,
      row.educationGraduationDate,
      row.currentAddress,
      row.houseNo,
      row.facebookAccount,
      row.maritalStatus,
      row.spouseName,
      row.spouseOccupation,
      row.childCount,
      row.fatherName,
      row.motherName,
      null,
    ];
    })],
  );

  const userIds = [...userIdByUsername.values()];
  const [teacherRows] = await connection.query<RowDataPacket[]>(
    `SELECT id,user_id FROM teachers WHERE user_id IN (?) FOR UPDATE`,
    [userIds],
  );
  const teacherIdByUserId = new Map(
    teacherRows.map((teacher) => [Number(teacher.user_id), Number(teacher.id)]),
  );
  const changedOn = bangkokNow().date;
  const employmentHistory = plans
    .filter((plan) => !plan.existingUserId || (
      plan.restoresActiveStatus && plan.currentEmploymentStatus !== "ปฏิบัติงาน"
    ))
    .map((plan) => {
      const userId = userIdByUsername.get(plan.row.username);
      const teacherId = userId ? teacherIdByUserId.get(userId) : undefined;
      if (!teacherId) throw new Error("ไม่สามารถอ่านข้อมูลบุคลากรหลังนำเข้าได้ครบทุกคน");
      return [
        teacherId,
        plan.existingUserId ? plan.currentEmploymentStatus : null,
        "ปฏิบัติงาน",
        plan.position.id,
        plan.departmentId,
        changedOn,
        reason,
        adminId,
      ];
    });
  if (employmentHistory.length) {
    await connection.query(
      `INSERT INTO staff_employment_history
        (teacher_id,old_status,new_status,position_id,department_id,effective_on,reason,actor_user_id)
       VALUES ?`,
      [employmentHistory],
    );
  }

  return { created, skipped: 0, total: plans.length, updated: plans.length - created };
}

async function commitImport(
  kind: ImportKind,
  csv: string,
  reason: string,
  actorUserId: number,
  previewToken: string,
): Promise<ImportWorkflowState> {
  const sizeErrors = validateCsvSize(csv);
  if (sizeErrors.length) return { errors: sizeErrors, kind, previewRows: [], reason, status: "error" };
  if (!reason) return { errors: [{ message: "กรุณาระบุเหตุผลการนำเข้าเพื่อบันทึก audit log" }], kind, previewRows: [], reason, status: "error" };
  if (!verifyImportPreviewToken(
    importPreviewSecret(),
    previewToken,
    { actorUserId, csv, kind, reason },
  )) {
    return {
      errors: [{ message: "ข้อมูลนำเข้าหรือเหตุผลเปลี่ยนไป หรือ Preview หมดอายุ กรุณาตรวจสอบข้อมูลใหม่ก่อนยืนยัน" }],
      kind,
      previewRows: [],
      reason,
      status: "error",
    };
  }

  const connection = await db.getConnection();
  let importLockAcquired = false;
  let transactionStarted = false;
  try {
    const initialResult = kind === "students"
      ? await planStudentImport(connection, csv)
      : await planStaffImport(connection, csv, true);
    if (initialResult.errors.length) {
      return {
        errors: initialResult.errors,
        kind,
        previewRows: initialResult.previewRows,
        reason,
        status: "error",
      };
    }
    const generatedPasswordHashes = new Map<number, string>();
    if (kind === "staff") {
      for (const plan of initialResult.plans as StaffPlan[]) {
        generatedPasswordHashes.set(
          plan.row.row,
          hashPassword(randomBytes(32).toString("hex")),
        );
      }
    }

    const [lockRows] = await connection.execute<RowDataPacket[]>(
      `SELECT GET_LOCK(:lockName,5) acquired`,
      { lockName: `ncss2026:import:${kind}` },
    );
    importLockAcquired = Number(lockRows[0]?.acquired) === 1;
    if (!importLockAcquired) throw new Error("มีการนำเข้าประเภทเดียวกันกำลังทำงานอยู่ กรุณารอสักครู่แล้วลองอีกครั้ง");

    await connection.beginTransaction();
    transactionStarted = true;

    const result = kind === "students"
      ? await planStudentImport(connection, csv, true)
      : await planStaffImport(connection, csv, false);

    if (result.errors.length) {
      await connection.rollback();
      transactionStarted = false;
      return { errors: result.errors, kind, previewRows: result.previewRows, reason, status: "error" };
    }

    const summary = kind === "students"
      ? await commitStudentImport(connection, result.plans as StudentPlan[], actorUserId, reason)
      : await commitStaffImport(
          connection,
          result.plans as StaffPlan[],
          generatedPasswordHashes,
          actorUserId,
          reason,
        );

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,new_values,reason)
       VALUES(:adminId,:action,:entityTable,:newValues,:reason)`,
      {
        action: kind === "students" ? "import_students_csv" : "import_staff_csv",
        adminId: actorUserId,
        entityTable: kind === "students" ? "students" : "users",
        newValues: JSON.stringify(summary),
        reason,
      },
    );
    await connection.commit();
    transactionStarted = false;

    revalidatePath("/admin/import-export");
    revalidatePath("/admin/people");
    revalidatePath("/people");
    revalidatePath("/homeroom");
    revalidatePath("/reports/attendance");
    revalidatePath("/reports/staff");

    return { errors: [], kind, previewRows: [], reason: "", status: "success", summary };
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    return stateFromError(kind, reason, error);
  } finally {
    if (importLockAcquired) {
      await connection.execute(`SELECT RELEASE_LOCK(:lockName)`, {
        lockName: `ncss2026:import:${kind}`,
      }).catch(() => undefined);
    }
    connection.release();
  }
}

export async function importWorkflowAction(
  _previousState: ImportWorkflowState,
  formData: FormData,
): Promise<ImportWorkflowState> {
  const admin = await requireRole(["admin"]);
  const kind = String(formData.get("kind") ?? "") as ImportKind;
  const intent = String(formData.get("intent") ?? "preview");
  const reason = String(formData.get("reason") ?? "").trim();
  const previewToken = String(formData.get("previewToken") ?? "");

  if (!["students", "staff"].includes(kind)) {
    return { ...emptyState(), errors: [{ message: "ไม่พบประเภทข้อมูลที่ต้องการนำเข้า" }], status: "error" };
  }
  if (reason.length > 255) {
    return {
      ...emptyState(),
      errors: [{ message: "เหตุผลการนำเข้าต้องไม่เกิน 255 ตัวอักษร" }],
      kind,
      reason,
      status: "error",
    };
  }

  const csv = intent === "commit"
    ? String(formData.get("csv") ?? "")
    : (await readCsvFormData(formData)).trim();

  return intent === "commit"
    ? commitImport(kind, csv, reason, admin.id, previewToken)
    : previewImport(kind, csv, reason, admin.id);
}
