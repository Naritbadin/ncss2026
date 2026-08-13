import assert from "node:assert/strict";
import test from "node:test";

import { studentProfileErrorFeedback } from "./student-profile-feedback.ts";

test("profile validation points students to the affected section", () => {
  assert.deepEqual(studentProfileErrorFeedback(new Error("INVALID_STUDENT_CITIZEN_ID")), {
    message: "เลขประจำตัวประชาชนต้องเป็นตัวเลข 13 หลัก กรุณาตรวจสอบในหมวดข้อมูลส่วนตัว",
    sectionId: "identity",
    sectionLabel: "ข้อมูลส่วนตัว",
  });
  assert.equal(studentProfileErrorFeedback(new Error("INVALID_CURRENT_ZIPCODE")).sectionId, "addresses");
  assert.equal(studentProfileErrorFeedback(new Error("PARENT_NAME_REQUIRED")).sectionId, "parents");
  assert.equal(studentProfileErrorFeedback(new Error("INVALID_STUDENT_NICKNAME")).sectionId, "identity");
});

test("profile validation keeps a useful fallback for unexpected failures", () => {
  assert.deepEqual(studentProfileErrorFeedback(new Error("CONNECTION_LOST")), {
    message: "ยังบันทึกไม่ได้ ข้อมูลที่กรอกยังอยู่ในหน้านี้ กรุณาตรวจการเชื่อมต่อแล้วลองอีกครั้ง",
    sectionId: null,
    sectionLabel: null,
  });
});
