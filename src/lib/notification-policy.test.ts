import assert from "node:assert/strict";
import test from "node:test";

import { notificationSchoolDay, notificationSlotIsDue, shouldRemindCheckIn, shouldRemindCheckOut } from "./notification-policy.ts";

test("scheduled notices only run in their fifteen-minute Bangkok window", () => {
  assert.equal(notificationSlotIsDue("check-in", "07:59"), false);
  assert.equal(notificationSlotIsDue("check-in", "08:00"), true);
  assert.equal(notificationSlotIsDue("check-in", "08:14"), true);
  assert.equal(notificationSlotIsDue("check-in", "08:15"), false);
  assert.equal(notificationSlotIsDue("check-out", "18:00"), true);
});

test("school calendar overrides weekend defaults", () => {
  assert.equal(notificationSchoolDay(null, true), false);
  assert.equal(notificationSchoolDay("school_day", true), true);
  assert.equal(notificationSchoolDay("holiday", false), false);
});

test("leave and official status suppress check-in reminders; only checked-in staff receive checkout reminders", () => {
  assert.equal(shouldRemindCheckIn(null, null), true);
  assert.equal(shouldRemindCheckIn(null, "ลากิจ"), false);
  assert.equal(shouldRemindCheckIn("08:10", "มาปฏิบัติงาน"), false);
  assert.equal(shouldRemindCheckOut(null, null), false);
  assert.equal(shouldRemindCheckOut("08:10", null), true);
  assert.equal(shouldRemindCheckOut("08:10", "16:30"), false);
});
