import assert from "node:assert/strict";
import test from "node:test";

import {
  directoryQuery,
  directoryType,
  resolveStaffPosition,
} from "./people-directory-utils.ts";

test("people directory opens on students unless staff is requested explicitly", () => {
  assert.equal(directoryType(), "students");
  assert.equal(directoryType("students"), "students");
  assert.equal(directoryType("unexpected"), "students");
  assert.equal(directoryType("staff"), "staff");
});

test("people directory trims and bounds search input", () => {
  assert.equal(directoryQuery("  สมชาย  "), "สมชาย");
  assert.equal(directoryQuery("x".repeat(120)).length, 100);
});

test("staff position never treats an advisor classroom as a job position", () => {
  assert.equal(resolveStaffPosition({
    catalogPosition: "ครู",
    legacyPosition: "ม.1/1",
    personnelType: null,
    role: "teacher",
  }), "ครู");
  assert.equal(resolveStaffPosition({
    catalogPosition: null,
    legacyPosition: "ม.1/1",
    personnelType: null,
    role: "teacher",
  }), "ครู/บุคลากร");
  assert.equal(resolveStaffPosition({
    catalogPosition: null,
    legacyPosition: "เจ้าหน้าที่ธุรการ",
    personnelType: null,
    role: "teacher",
  }), "เจ้าหน้าที่ธุรการ");
});
