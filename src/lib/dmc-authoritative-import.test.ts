import assert from "node:assert/strict";
import test from "node:test";

import { classifyDmcStudentImport } from "./dmc-authoritative-import.ts";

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
