import assert from "node:assert/strict";
import test from "node:test";

import { classifyDmcPlannedAction, classifyDmcStudentImport, dmcStudentNeedsReentry } from "./dmc-authoritative-import.ts";

test("DMC cannot reactivate a suspended, transferred, graduated, or deleted student", () => {
  for (const currentStatusCode of ["suspended", "transferred", "dropped_out", "graduated"]) {
    assert.equal(dmcStudentNeedsReentry({ currentStatusCode, legacyStatus: "กำลังศึกษา", deleted: false }), true);
  }
  assert.equal(dmcStudentNeedsReentry({ currentStatusCode: "studying", legacyStatus: "กำลังศึกษา", deleted: true }), true);
  assert.equal(dmcStudentNeedsReentry({ currentStatusCode: "studying", legacyStatus: "กำลังศึกษา", deleted: false }), false);
  assert.equal(dmcStudentNeedsReentry({ currentStatusCode: null, legacyStatus: "ย้ายออก", deleted: false }), true);
  assert.equal(dmcStudentNeedsReentry({ currentStatusCode: null, legacyStatus: "กำลังศึกษา", deleted: false }), false);
});

test("classifies a student absent from the system as a create", () => {
  assert.deepEqual(
    classifyDmcStudentImport({ existingStudentId: null, currentClassroomId: null, targetClassroomId: 12 }),
    { action: "create", moved: false },
  );
});

test("classifies an existing student in the same classroom as an update", () => {
  assert.deepEqual(
    classifyDmcStudentImport({ existingStudentId: 7, currentClassroomId: 12, targetClassroomId: 12 }),
    { action: "update", moved: false },
  );
});

test("classifies an existing student in another or no current classroom as a move", () => {
  assert.deepEqual(
    classifyDmcStudentImport({ existingStudentId: 7, currentClassroomId: 8, targetClassroomId: 12 }),
    { action: "update", moved: true },
  );
  assert.deepEqual(
    classifyDmcStudentImport({ existingStudentId: 7, currentClassroomId: null, targetClassroomId: 12 }),
    { action: "update", moved: true },
  );
});

test("skips an unchanged studying student but updates changed or reactivated records", () => {
  assert.equal(classifyDmcPlannedAction({ action: "update", isCompleteMatch: true, moved: false, previousStatusCode: "studying" }), "skip");
  assert.equal(classifyDmcPlannedAction({ action: "update", isCompleteMatch: false, moved: false, previousStatusCode: "studying" }), "update");
  assert.equal(classifyDmcPlannedAction({ action: "update", isCompleteMatch: true, moved: false, previousStatusCode: "inactive" }), "update");
});
