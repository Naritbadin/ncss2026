import assert from "node:assert/strict";
import test from "node:test";

import {
  calendarEventDayNumber,
  calendarEventTotalDays,
  nextCalendarDate,
} from "./calendar-event.ts";

test("calendar event ranges count every covered date", () => {
  assert.equal(calendarEventTotalDays("2026-08-27", null), 1);
  assert.equal(calendarEventTotalDays("2026-08-27", "2026-08-31"), 5);
  assert.equal(calendarEventTotalDays("2026-12-30", "2027-01-02"), 4);
  assert.equal(calendarEventTotalDays("2026-08-31", "2026-08-30"), 0);
});

test("calendar event day number identifies progress within a multi-day event", () => {
  assert.equal(calendarEventDayNumber("2026-08-27", "2026-08-31", "2026-08-27"), 1);
  assert.equal(calendarEventDayNumber("2026-08-27", "2026-08-31", "2026-08-29"), 3);
  assert.equal(calendarEventDayNumber("2026-08-27", "2026-08-31", "2026-08-31"), 5);
  assert.equal(calendarEventDayNumber("2026-08-27", "2026-08-31", "2026-09-01"), null);
});

test("next calendar date works across month and leap-year boundaries", () => {
  assert.equal(nextCalendarDate("2026-08-31"), "2026-09-01");
  assert.equal(nextCalendarDate("2028-02-28"), "2028-02-29");
  assert.equal(nextCalendarDate("invalid"), "");
});
