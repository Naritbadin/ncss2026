import assert from "node:assert/strict";
import test from "node:test";

import { activeStaffInRangeSql, activeStaffOnDateSql } from "./staff-roster.ts";

test("daily staff rosters include trainees only during their inclusive placement", () => {
  assert.match(activeStaffOnDateSql("selectedDate"), /training_starts_on<=:selectedDate/);
  assert.match(activeStaffOnDateSql("selectedDate"), /training_ends_on>=:selectedDate/);
});

test("monthly staff rosters include trainees whose placement overlaps the month", () => {
  assert.match(activeStaffInRangeSql("rangeStart", "rangeEnd"), /training_starts_on<:rangeEnd/);
  assert.match(activeStaffInRangeSql("rangeStart", "rangeEnd"), /training_ends_on>=:rangeStart/);
});
