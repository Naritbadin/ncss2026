import { readSheet, type CellValue } from "read-excel-file/node";

export type DmcImportIssue = { message: string; row?: number };

type DmcParent = {
  firstname: string;
  lastname: string;
  occupation: string | null;
  prefix: string | null;
};

type DmcCell = CellValue<number> | null;

export type DmcStudentRow = {
  address: {
    district: string | null;
    houseNo: string | null;
    moo: string | null;
    province: string | null;
    road: string | null;
    subdistrict: string | null;
  };
  birthDate: string;
  bloodType: string | null;
  citizenId: string;
  classLevel: string;
  disadvantageStatus: string | null;
  ethnicity: string;
  father: DmcParent | null;
  firstname: string;
  gender: "F" | "M";
  guardian: (DmcParent & { relationship: string | null }) | null;
  heightCm: number;
  lastname: string;
  mother: DmcParent | null;
  nationality: string;
  prefix: string;
  religion: string;
  room: number;
  rowNumber: number;
  studentCode: string;
  weightKg: number;
};

const DMC_COLUMN_COUNT = 36;
const DMC_MAX_ROWS = 2000;
const PLACEHOLDERS = new Set(["", "-", "ไม่ระบุ", "n/a"]);
const DMC_HEADERS = [
  ["เลขประจำตัวนักเรียน", "เลขประจำตัวประชาชน"], ["ชั้น"], ["ห้อง"], ["เลขประจำตัวนักเรียน"], ["เพศ"],
  ["คำนำหน้าชื่อ"], ["ชื่อ"], ["นามสกุล"], ["วันเกิด"], ["อายุ(ปี)"], ["น้ำหนัก"], ["ส่วนสูง"],
  ["กลุ่มเลือด"], ["ศาสนา"], ["เชื้อชาติ"], ["สัญชาติ"], ["บ้านเลขที่"], ["หมู่"], ["ถนน/ซอย"],
  ["ตำบล"], ["อำเภอ"], ["จังหวัด"], ["คำนำหน้าชื่อผู้ปกครอง"], ["ชื่อผู้ปกครอง"],
  ["นามสกุลผู้ปกครอง"], ["อาชีพของผู้ปกครอง"], ["ความเกี่ยวข้องของผู้ปกครองกับนักเรียน"],
  ["คำนำหน้าชื่อบิดา"], ["ชื่อบิดา"], ["นามสกุลบิดา"], ["อาชีพของบิดา"], ["คำนำหน้าชื่อมารดา"],
  ["ชื่อมารดา"], ["นามสกุลมารดา"], ["อาชีพของมารดา"], ["ความด้อยโอกาส"],
] as const;

function text(value: DmcCell | undefined) {
  return value === null || value === undefined ? "" : String(value).replace(/\u00a0/g, " ").trim();
}

function optionalText(value: DmcCell | undefined) {
  const normalized = text(value);
  return PLACEHOLDERS.has(normalized.toLowerCase()) ? null : normalized;
}

function parent(row: DmcCell[], prefixIndex: number, firstnameIndex: number, lastnameIndex: number, occupationIndex: number) {
  const firstname = optionalText(row[firstnameIndex]);
  const lastname = optionalText(row[lastnameIndex]);
  if (!firstname || !lastname) return null;
  return {
    firstname,
    lastname,
    occupation: optionalText(row[occupationIndex]),
    prefix: optionalText(row[prefixIndex]),
  };
}

function buddhistDate(value: DmcCell | undefined) {
  const match = text(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]) - 543;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

function validCitizenId(value: string) {
  if (!/^\d{13}$/.test(value)) return false;
  const sum = [...value.slice(0, 12)].reduce((total, digit, index) => total + Number(digit) * (13 - index), 0);
  return (11 - (sum % 11)) % 10 === Number(value[12]);
}

export function normalizeDmcStudentSheet(sheet: DmcCell[][]) {
  const errors: DmcImportIssue[] = [];
  if (!sheet.length) return { errors: [{ message: "ไม่พบข้อมูลในไฟล์ DMC" }], rows: [] as DmcStudentRow[] };
  if (sheet[0].length !== DMC_COLUMN_COUNT) {
    return { errors: [{ message: `ไฟล์ DMC ต้องมี ${DMC_COLUMN_COUNT} คอลัมน์ แต่พบ ${sheet[0].length} คอลัมน์` }], rows: [] as DmcStudentRow[] };
  }
  for (const [index, allowed] of DMC_HEADERS.entries()) {
    if (!allowed.some((header) => header === text(sheet[0][index]))) {
      return {
        errors: [{ message: `หัวคอลัมน์ที่ ${index + 1} ไม่ตรงกับรูปแบบ DMC (คาดว่า ${allowed.join(" หรือ ")})` }],
        rows: [] as DmcStudentRow[],
      };
    }
  }
  if (sheet.length - 1 > DMC_MAX_ROWS) {
    return { errors: [{ message: `ไฟล์ DMC มีนักเรียนเกิน ${DMC_MAX_ROWS} คน` }], rows: [] as DmcStudentRow[] };
  }

  const rows: DmcStudentRow[] = [];
  const citizenIds = new Set<string>();
  const studentCodes = new Set<string>();
  for (const [index, source] of sheet.slice(1).entries()) {
    const rowNumber = index + 2;
    if (!source.some((value) => value !== null && text(value))) continue;
    const citizenId = text(source[0]);
    const studentCode = text(source[3]);
    const birthDate = buddhistDate(source[8]);
    const room = Number(source[2]);
    const genderText = text(source[4]);
    const weightKg = Number(source[10]);
    const heightCm = Number(source[11]);
    const bloodType = optionalText(source[12]);
    if (!validCitizenId(citizenId)) errors.push({ row: rowNumber, message: `แถวที่ ${rowNumber}: เลขบัตรประชาชนไม่ถูกต้อง` });
    if (!/^\d{1,15}$/.test(studentCode)) errors.push({ row: rowNumber, message: `แถวที่ ${rowNumber}: รหัสนักเรียนไม่ถูกต้อง` });
    if (!birthDate) errors.push({ row: rowNumber, message: `แถวที่ ${rowNumber}: วันเกิดต้องเป็น วัน/เดือน/พ.ศ. ที่ถูกต้อง` });
    if (!Number.isInteger(room) || room < 1 || room > 20) errors.push({ row: rowNumber, message: `แถวที่ ${rowNumber}: ห้องไม่ถูกต้อง` });
    if (!["ช", "ญ"].includes(genderText)) errors.push({ row: rowNumber, message: `แถวที่ ${rowNumber}: เพศต้องเป็น ช หรือ ญ` });
    if (!Number.isFinite(weightKg) || weightKg < 10 || weightKg > 300) errors.push({ row: rowNumber, message: `แถวที่ ${rowNumber}: น้ำหนักไม่อยู่ในช่วงที่รองรับ` });
    if (!Number.isFinite(heightCm) || heightCm < 50 || heightCm > 250) errors.push({ row: rowNumber, message: `แถวที่ ${rowNumber}: ส่วนสูงไม่อยู่ในช่วงที่รองรับ` });
    if (bloodType && !["A", "B", "AB", "O"].includes(bloodType)) errors.push({ row: rowNumber, message: `แถวที่ ${rowNumber}: กลุ่มเลือดไม่ถูกต้อง` });
    if (studentCodes.has(studentCode)) errors.push({ row: rowNumber, message: `แถวที่ ${rowNumber}: รหัสนักเรียนซ้ำในไฟล์` });
    if (citizenIds.has(citizenId)) errors.push({ row: rowNumber, message: `แถวที่ ${rowNumber}: เลขบัตรประชาชนซ้ำในไฟล์` });
    studentCodes.add(studentCode);
    citizenIds.add(citizenId);

    const guardian = parent(source, 22, 23, 24, 25);
    rows.push({
      address: {
        district: optionalText(source[20]),
        houseNo: optionalText(source[16]),
        moo: optionalText(source[17]),
        province: optionalText(source[21]),
        road: optionalText(source[18]),
        subdistrict: optionalText(source[19]),
      },
      birthDate: birthDate ?? "",
      bloodType,
      citizenId,
      classLevel: text(source[1]),
      disadvantageStatus: optionalText(source[35]),
      ethnicity: text(source[14]),
      father: parent(source, 27, 28, 29, 30),
      firstname: text(source[6]),
      gender: genderText === "ญ" ? "F" : "M",
      guardian: guardian ? { ...guardian, relationship: optionalText(source[26]) } : null,
      heightCm,
      lastname: text(source[7]),
      mother: parent(source, 31, 32, 33, 34),
      nationality: text(source[15]),
      prefix: text(source[5]),
      religion: text(source[13]),
      room,
      rowNumber,
      studentCode,
      weightKg,
    });
  }
  return { errors, rows };
}

export async function parseDmcStudentWorkbook(buffer: Buffer) {
  const sheet = await readSheet(buffer);
  return normalizeDmcStudentSheet(sheet);
}
