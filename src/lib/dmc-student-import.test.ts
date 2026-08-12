import assert from "node:assert/strict";
import test from "node:test";

import { normalizeDmcStudentSheet } from "./dmc-student-import.ts";

const headers = [
  "เลขประจำตัวนักเรียน", "ชั้น", "ห้อง", "เลขประจำตัวนักเรียน", "เพศ", "คำนำหน้าชื่อ",
  "ชื่อ", "นามสกุล", "วันเกิด", "อายุ(ปี)", "น้ำหนัก", "ส่วนสูง", "กลุ่มเลือด", "ศาสนา",
  "เชื้อชาติ", "สัญชาติ", "บ้านเลขที่", "หมู่", "ถนน/ซอย", "ตำบล", "อำเภอ", "จังหวัด",
  "คำนำหน้าชื่อผู้ปกครอง", "ชื่อผู้ปกครอง", "นามสกุลผู้ปกครอง", "อาชีพของผู้ปกครอง",
  "ความเกี่ยวข้องของผู้ปกครองกับนักเรียน", "คำนำหน้าชื่อบิดา", "ชื่อบิดา", "นามสกุลบิดา",
  "อาชีพของบิดา", "คำนำหน้าชื่อมารดา", "ชื่อมารดา", "นามสกุลมารดา", "อาชีพของมารดา",
  "ความด้อยโอกาส",
];
const validDataRow = [
  "1101700207030", "ม.1", 2, "69001", "ช", "เด็กชาย", "ทดสอบ", "ระบบ", "9/2/2556", 13,
  42, 155, "-", "พุทธ", "ไทย", "ไทย", "12/3", "4", "-", "นาจาน", "สีชมพู", "ขอนแก่น",
  "นาง", "ผู้", "ปกครอง", "เกษตรกรรม", "มารดา", "นาย", "บิดา", "ระบบ", "รับจ้าง",
  "นาง", "มารดา", "ระบบ", "เกษตรกรรม", "เด็กยากจน|กำพร้า",
];

test("normalizes one DMC enrichment row without treating placeholders as data", () => {
  const result = normalizeDmcStudentSheet([
    headers,
    validDataRow,
  ]);

  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rows, [{
    address: {
      district: "สีชมพู",
      houseNo: "12/3",
      moo: "4",
      province: "ขอนแก่น",
      road: null,
      subdistrict: "นาจาน",
    },
    birthDate: "2013-02-09",
    bloodType: null,
    citizenId: "1101700207030",
    classLevel: "ม.1",
    disadvantageStatus: "เด็กยากจน|กำพร้า",
    ethnicity: "ไทย",
    father: { firstname: "บิดา", lastname: "ระบบ", occupation: "รับจ้าง", prefix: "นาย" },
    firstname: "ทดสอบ",
    gender: "M",
    guardian: {
      firstname: "ผู้",
      lastname: "ปกครอง",
      occupation: "เกษตรกรรม",
      prefix: "นาง",
      relationship: "มารดา",
    },
    heightCm: 155,
    lastname: "ระบบ",
    mother: { firstname: "มารดา", lastname: "ระบบ", occupation: "เกษตรกรรม", prefix: "นาง" },
    nationality: "ไทย",
    prefix: "เด็กชาย",
    religion: "พุทธ",
    room: 2,
    rowNumber: 2,
    studentCode: "69001",
    weightKg: 42,
  }]);
});

test("rejects a workbook whose DMC columns are out of order", () => {
  const wrongHeaders = [...headers];
  wrongHeaders[8] = "วันที่สมัครเรียน";

  const result = normalizeDmcStudentSheet([wrongHeaders]);

  assert.equal(result.rows.length, 0);
  assert.match(result.errors[0]?.message ?? "", /หัวคอลัมน์ที่ 9/);
});

test("rejects duplicate student and citizen identifiers in one DMC file", () => {
  const duplicate = [...validDataRow];
  duplicate[6] = "อีกคน";

  const result = normalizeDmcStudentSheet([headers, validDataRow, duplicate]);

  assert.equal(result.errors.length, 2);
  assert.match(result.errors[0]?.message ?? "", /รหัสนักเรียนซ้ำ/);
  assert.match(result.errors[1]?.message ?? "", /เลขบัตรประชาชนซ้ำ/);
});

test("rejects invalid DMC categorical and health values", () => {
  const invalid = [...validDataRow];
  invalid[2] = 0;
  invalid[4] = "X";
  invalid[10] = 5;
  invalid[11] = 500;
  invalid[12] = "Z";

  const result = normalizeDmcStudentSheet([headers, invalid]);

  assert.equal(result.errors.length, 5);
  assert.match(result.errors.map((error) => error.message).join("\n"), /ห้อง|เพศ|น้ำหนัก|ส่วนสูง|กลุ่มเลือด/);
});
