import assert from "node:assert/strict";
import test from "node:test";

import { parseClassroomAdvisorSelection } from "./classroom-advisor-selection.ts";

test("a classroom can save multiple advisors with exactly one selected primary", () => {
  const formData = new FormData();
  formData.set("classroomId", "12");
  formData.append("advisorUserIds", "41");
  formData.append("advisorUserIds", "42");
  formData.append("acknowledgedMoveUserIds", "41");
  formData.append("acknowledgedMoveUserIds", "41");
  formData.set("primaryAdvisorUserId", "42");
  formData.set("reason", "ปรับครูที่ปรึกษาประจำปี");

  assert.deepEqual(parseClassroomAdvisorSelection(formData), {
    acknowledgedMoveUserIds: [41],
    advisorUserIds: [41, 42],
    classroomId: 12,
    primaryAdvisorUserId: 42,
    reason: "ปรับครูที่ปรึกษาประจำปี",
  });
});

test("a non-empty advisor list requires one primary advisor", () => {
  const formData = new FormData();
  formData.set("classroomId", "12");
  formData.append("advisorUserIds", "41");
  formData.set("reason", "เพิ่มครูที่ปรึกษา");

  assert.throws(
    () => parseClassroomAdvisorSelection(formData),
    /PRIMARY_ADVISOR_REQUIRED/,
  );
});

test("the primary advisor must also be selected for the classroom", () => {
  const formData = new FormData();
  formData.set("classroomId", "12");
  formData.append("advisorUserIds", "41");
  formData.append("advisorUserIds", "41");
  formData.set("primaryAdvisorUserId", "42");
  formData.set("reason", "เปลี่ยนครูที่ปรึกษาหลัก");

  assert.throws(
    () => parseClassroomAdvisorSelection(formData),
    /PRIMARY_ADVISOR_NOT_SELECTED/,
  );
});

test("an empty advisor list is allowed and has no primary advisor", () => {
  const formData = new FormData();
  formData.set("classroomId", "12");
  formData.set("reason", "ถอดครูที่ปรึกษาทั้งหมดเพื่อรอการแต่งตั้งใหม่");

  assert.deepEqual(parseClassroomAdvisorSelection(formData), {
    acknowledgedMoveUserIds: [],
    advisorUserIds: [],
    classroomId: 12,
    primaryAdvisorUserId: null,
    reason: "ถอดครูที่ปรึกษาทั้งหมดเพื่อรอการแต่งตั้งใหม่",
  });
});
