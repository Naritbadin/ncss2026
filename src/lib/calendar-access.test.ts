import assert from "node:assert/strict";
import test from "node:test";

import {
  canManageCalendarEvent,
  canManageSchoolCalendar,
} from "./calendar-access.ts";

test("admin and executive can manage every school calendar event", () => {
  assert.equal(canManageCalendarEvent("admin", 1, 99), true);
  assert.equal(canManageCalendarEvent("executive", 2, 99), true);
});

test("teacher can manage only calendar events they created", () => {
  assert.equal(canManageCalendarEvent("teacher", 3, 3), true);
  assert.equal(canManageCalendarEvent("teacher", 3, 4), false);
});

test("trainee manages calendar events with the same scope as a teacher", () => {
  assert.equal(canManageCalendarEvent("trainee", 3, 3), true);
  assert.equal(canManageCalendarEvent("trainee", 3, 4), false);
  assert.equal(canManageSchoolCalendar("trainee"), false);
});

test("only admin and executive can manage school-day overrides", () => {
  assert.equal(canManageSchoolCalendar("admin"), true);
  assert.equal(canManageSchoolCalendar("executive"), true);
  assert.equal(canManageSchoolCalendar("teacher"), false);
});
