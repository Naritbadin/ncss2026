import assert from "node:assert/strict";
import test from "node:test";

import { activeStudentNavigationHref } from "./student-navigation.ts";

test("selects the exact student home route", () => {
  assert.equal(activeStudentNavigationHref("/student"), "/student");
  assert.equal(activeStudentNavigationHref("/student-card"), undefined);
});

test("selects the closest matching nested student route", () => {
  assert.equal(
    activeStudentNavigationHref("/student/attendance/history"),
    "/student/attendance",
  );
  assert.equal(activeStudentNavigationHref("/student/sdq/self"), "/student/sdq");
  assert.equal(activeStudentNavigationHref("/student/calendar"), "/student/calendar");
  assert.equal(
    activeStudentNavigationHref("/student/sdq/results/12"),
    "/student/sdq/results",
  );
});
