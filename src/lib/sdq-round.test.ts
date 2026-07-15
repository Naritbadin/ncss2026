import assert from "node:assert/strict";
import test from "node:test";

import { doDateRangesOverlap, isSdqRoundConfigurationValid } from "./sdq-round.ts";

const academicYear = {
  academicYearId: 10,
  endsOn: "2027-03-31",
  startsOn: "2026-05-01",
};

test("accepts an SDQ round contained by its academic year and selected term", () => {
  assert.equal(isSdqRoundConfigurationValid(
    { academicYearId: 10, endsOn: "2026-10-31", startsOn: "2026-08-01" },
    academicYear,
    { academicYearId: 10, endsOn: "2026-10-31", startsOn: "2026-05-01" },
  ), true);
});

test("rejects a round outside the year or attached to a term from another year", () => {
  assert.equal(isSdqRoundConfigurationValid(
    { academicYearId: 10, endsOn: "2027-04-01", startsOn: "2027-01-01" },
    academicYear,
  ), false);
  assert.equal(isSdqRoundConfigurationValid(
    { academicYearId: 10, endsOn: "2026-10-31", startsOn: "2026-08-01" },
    academicYear,
    { academicYearId: 99, endsOn: "2026-10-31", startsOn: "2026-05-01" },
  ), false);
});

test("treats touching inclusive date ranges as overlapping", () => {
  assert.equal(doDateRangesOverlap(
    { endsOn: "2026-09-30", startsOn: "2026-04-01" },
    { endsOn: "2027-03-31", startsOn: "2026-09-30" },
  ), true);
  assert.equal(doDateRangesOverlap(
    { endsOn: "2026-09-29", startsOn: "2026-04-01" },
    { endsOn: "2027-03-31", startsOn: "2026-09-30" },
  ), false);
});
