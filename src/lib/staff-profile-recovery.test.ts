import assert from "node:assert/strict";
import { test } from "node:test";

import { staffProfileErrorTarget } from "./staff-profile-recovery.ts";

test("staff validation points to the affected section and field", () => {
  assert.deepEqual(staffProfileErrorTarget(new Error("INVALID_STAFF_CITIZEN_ID")), {
    fieldName: "citizenId",
    sectionId: "personal",
    sectionLabel: "ข้อมูลส่วนตัว",
  });
  assert.deepEqual(staffProfileErrorTarget(new Error("INVALID_POSITION_ID")), {
    fieldName: "positionId",
    sectionId: "work",
    sectionLabel: "ตำแหน่งงาน",
  });
  assert.deepEqual(staffProfileErrorTarget(new Error("INVALID_EDUCATION_GRADUATION_DATE")), {
    fieldName: "educationGraduationDate",
    sectionId: "education",
    sectionLabel: "การศึกษา",
  });
  assert.deepEqual(staffProfileErrorTarget(new Error("INVALID_STAFF_EMAIL")), {
    fieldName: "email",
    sectionId: "contact",
    sectionLabel: "การติดต่อ",
  });
  assert.deepEqual(staffProfileErrorTarget(new Error("INVALID_CHILD_COUNT")), {
    fieldName: "childCount",
    sectionId: "family",
    sectionLabel: "ครอบครัว",
  });
});

test("unexpected failures do not claim a specific field", () => {
  assert.equal(staffProfileErrorTarget(new Error("ER_LOCK_WAIT_TIMEOUT")), null);
});
