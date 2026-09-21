import assert from "node:assert/strict";
import test from "node:test";

import {
  studentAttendanceWorkflowStep,
  submitStudentAttendanceDraft,
  summarizeStudentAttendanceDraft,
} from "./student-attendance-draft.ts";

test("attendance workflow advances from roster to required details and final review", () => {
  assert.equal(studentAttendanceWorkflowStep({ canSubmit: false, hasStudents: false, submitted: false }), 1);
  assert.equal(studentAttendanceWorkflowStep({ canSubmit: false, hasStudents: true, submitted: false }), 2);
  assert.equal(studentAttendanceWorkflowStep({ canSubmit: true, hasStudents: true, submitted: false }), 3);
  assert.equal(studentAttendanceWorkflowStep({ canSubmit: true, hasStudents: true, submitted: true }), null);
});

test("attendance draft reports totals, changes, attention, and roster completeness", () => {
  const summary = summarizeStudentAttendanceDraft(
    [
      { id: 1, initialStatus: "มาเรียน" },
      { id: 2, initialStatus: "มาเรียน" },
      { id: 3, initialStatus: "สาย" },
    ],
    { 1: "มาเรียน", 2: "ขาด", 3: "สาย" },
  );

  assert.deepEqual(summary.counts, {
    "มาเรียน": 1,
    "กิจกรรม": 0,
    "ขออนุญาตเข้าสาย": 0,
    "สาย": 1,
    "ลาป่วย": 0,
    "ลากิจ": 0,
    "ขาด": 1,
  });
  assert.equal(summary.attentionCount, 2);
  assert.equal(summary.changedCount, 1);
  assert.equal(summary.incompleteCount, 0);
  assert.equal(summary.canSubmit, true);
});

test("attendance draft blocks authorized late until its note is filled", () => {
  const students = [{ id: 1, initialStatus: "มาเรียน" as const }];
  const selected = { 1: "ขออนุญาตเข้าสาย" as const };

  assert.equal(summarizeStudentAttendanceDraft(students, selected).canSubmit, false);
  const summary = summarizeStudentAttendanceDraft(students, selected, { 1: "ผู้ปกครองพาไปพบแพทย์" });
  assert.equal(summary.canSubmit, true);
  assert.equal(summary.attentionCount, 1);
  assert.equal(summary.missingRequiredNoteCount, 0);
});

test("attendance draft cannot submit while any roster status is missing", () => {
  const summary = summarizeStudentAttendanceDraft(
    [
      { id: 1, initialStatus: "มาเรียน" },
      { id: 2, initialStatus: "มาเรียน" },
    ],
    { 1: "มาเรียน" },
  );

  assert.equal(summary.incompleteCount, 1);
  assert.equal(summary.canSubmit, false);
  assert.equal(Object.values(summary.counts).reduce((total, count) => total + count, 0), 1);
});

test("attendance draft explains recovery when the request fails before the server responds", async () => {
  const result = await submitStudentAttendanceDraft(new FormData(), async () => {
    throw new Error("network disconnected");
  });

  assert.deepEqual(result, {
    ok: false,
    message: "ส่งข้อมูลไม่สำเร็จ ค่าที่เลือกยังอยู่ในหน้านี้ กรุณาตรวจการเชื่อมต่อแล้วกดลองอีกครั้ง",
  });
});
