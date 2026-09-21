import assert from "node:assert/strict";
import test from "node:test";

import { adjacentCalendarMonth } from "./calendar-month.ts";

test("calendar month navigation crosses year boundaries", () => {
  assert.equal(adjacentCalendarMonth("2026-01", -1), "2025-12");
  assert.equal(adjacentCalendarMonth("2026-12", 1), "2027-01");
  assert.equal(adjacentCalendarMonth("2026-09", -1), "2026-08");
  assert.equal(adjacentCalendarMonth("2026-09", 1), "2026-10");
});
