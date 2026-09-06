import assert from "node:assert/strict";
import test from "node:test";

import {
  staffAdminEarlyCheckoutDecision,
  staffCheckoutAvailableAt,
  staffSelfCheckoutDecision,
} from "./staff-checkout-policy.ts";

test("publishes the Bangkok 16:00 availability timestamp for the selected school date", () => {
  assert.equal(staffCheckoutAvailableAt("2026-09-01"), "2026-09-01T16:00:00+07:00");
});

test("blocks staff self check-out at 15:59", () => {
  assert.deepEqual(
    staffSelfCheckoutDecision({
      isHoliday: false,
      minutes: 15 * 60 + 59,
      timeIn: "08:00:00",
      timeOut: null,
    }),
    { allowed: false, reason: "TOO_EARLY" },
  );
});

test("allows staff self check-out at 16:00", () => {
  assert.deepEqual(
    staffSelfCheckoutDecision({
      isHoliday: false,
      minutes: 16 * 60,
      timeIn: "08:00:00",
      timeOut: null,
    }),
    { allowed: true },
  );
});

test("requires a check-in before self check-out", () => {
  assert.deepEqual(
    staffSelfCheckoutDecision({
      isHoliday: false,
      minutes: 16 * 60,
      timeIn: null,
      timeOut: null,
    }),
    { allowed: false, reason: "CHECK_IN_REQUIRED" },
  );
});

test("keeps the first check-out when a time already exists", () => {
  assert.deepEqual(
    staffSelfCheckoutDecision({
      isHoliday: false,
      minutes: 17 * 60,
      timeIn: "08:00:00",
      timeOut: "16:10:00",
    }),
    { allowed: false, reason: "ALREADY_CHECKED_OUT" },
  );
});

test("blocks self check-out on a school holiday", () => {
  assert.deepEqual(
    staffSelfCheckoutDecision({
      isHoliday: true,
      minutes: 16 * 60,
      timeIn: "08:00:00",
      timeOut: null,
    }),
    { allowed: false, reason: "SCHOOL_HOLIDAY" },
  );
});

test("allows admin to record an early check-out at 15:59 for staff who checked in", () => {
  assert.deepEqual(
    staffAdminEarlyCheckoutDecision({
      minutes: 15 * 60 + 59,
      timeIn: "08:00:00",
      timeOut: null,
    }),
    { allowed: true },
  );
});

test("does not offer the early check-out exception at 16:00", () => {
  assert.deepEqual(
    staffAdminEarlyCheckoutDecision({
      minutes: 16 * 60,
      timeIn: "08:00:00",
      timeOut: null,
    }),
    { allowed: false, reason: "NOT_ELIGIBLE" },
  );
});

test("does not let admin create an early check-out without a check-in or over an existing check-out", () => {
  assert.equal(staffAdminEarlyCheckoutDecision({ minutes: 15 * 60, timeIn: null, timeOut: null }).allowed, false);
  assert.equal(staffAdminEarlyCheckoutDecision({ minutes: 15 * 60, timeIn: "08:00:00", timeOut: "14:00:00" }).allowed, false);
});
