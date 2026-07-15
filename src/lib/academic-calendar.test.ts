import assert from "node:assert/strict";
import test from "node:test";

import { isAcademicPreparationRangeValid, isDateRangeWithin } from "./academic-calendar.ts";

test("isDateRangeWithin accepts only child ranges contained by the academic year", () => {
  assert.equal(isDateRangeWithin("2026-05-01", "2027-03-31", "2026-05-15", "2026-10-15"), true);
  assert.equal(isDateRangeWithin("2026-05-01", "2027-03-31", "2026-04-30", "2026-10-15"), false);
  assert.equal(isDateRangeWithin("2026-05-01", "2027-03-31", "2026-10-15", "2027-04-01"), false);
});

test("isAcademicPreparationRangeValid rejects overlapping or reversed terms", () => {
  const valid = {
    startsOn: "2026-05-01",
    endsOn: "2027-03-31",
    term1StartsOn: "2026-05-15",
    term1EndsOn: "2026-10-15",
    term2StartsOn: "2026-11-01",
    term2EndsOn: "2027-03-15",
  };

  assert.equal(isAcademicPreparationRangeValid(valid), true);
  assert.equal(isAcademicPreparationRangeValid({ ...valid, term2StartsOn: "2026-10-15" }), false);
  assert.equal(isAcademicPreparationRangeValid({ ...valid, term1EndsOn: "2026-04-01" }), false);
});
