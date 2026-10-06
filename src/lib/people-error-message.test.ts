import assert from "node:assert/strict";
import test from "node:test";

import { peopleErrorMessage } from "./people-error-message.ts";

test("staff profile validation explains the field and recovery", () => {
  assert.equal(
    peopleErrorMessage(new Error("INVALID_STAFF_CITIZEN_ID")),
    "เลขประจำตัวประชาชนต้องเป็นตัวเลข 13 หลัก",
  );
  assert.equal(
    peopleErrorMessage(new Error("INVALID_POSITION_ID")),
    "กรุณาเลือกตำแหน่งจากข้อมูลหลักก่อนบันทึก",
  );
  assert.equal(
    peopleErrorMessage(new Error("INVALID_TRAINING_DATES")),
    "กรุณาระบุวันเริ่มและวันสิ้นสุดการฝึกสอน โดยวันสิ้นสุดต้องไม่ก่อนวันเริ่ม",
  );
});

test("duplicate database values use a safe actionable message", () => {
  const error = Object.assign(new Error("Duplicate entry"), { code: "ER_DUP_ENTRY" });
  assert.equal(
    peopleErrorMessage(error),
    "ชื่อผู้ใช้ รหัสบุคลากร หรือเลขประจำตัวประชาชนซ้ำกับข้อมูลที่มีอยู่ กรุณาตรวจสอบอีกครั้ง",
  );
});

test("student registry date errors explain the Thai date format", () => {
  for (const field of ["INVALID_STUDENT_ADMISSION_DATE", "INVALID_STUDENT_GRADUATION_DATE"]) {
    assert.equal(peopleErrorMessage(new Error(field)), "วันที่ไม่ถูกต้อง กรุณากรอกเป็น วว/ดด/พ.ศ. และตรวจสอบว่าเป็นวันที่ที่มีอยู่จริง");
  }
});
