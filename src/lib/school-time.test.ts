import assert from "node:assert/strict";
import test from "node:test";

import { bangkokNow, monthRange, normalizeDateInput, normalizeMonthInput } from "./school-time.ts";

test("bangkokNow advances the school date at Bangkok midnight", () => {
  assert.equal(bangkokNow(new Date("2026-07-14T16:59:59.000Z")).date, "2026-07-14");
  assert.equal(bangkokNow(new Date("2026-07-14T17:00:00.000Z")).date, "2026-07-15");
});

test("normalizeDateInput accepts Gregorian and Buddhist dates that exist", () => {
  assert.equal(normalizeDateInput("2028-02-29"), "2028-02-29");
  assert.equal(normalizeDateInput("2571-02-29"), "2028-02-29");
});

test("normalizeDateInput rejects impossible calendar dates", () => {
  assert.equal(normalizeDateInput("2026-02-29"), null);
  assert.equal(normalizeDateInput("2026-04-31"), null);
  assert.equal(normalizeDateInput("2026-13-01"), null);
});

test("monthRange validates the month and returns an exclusive end", () => {
  assert.deepEqual(monthRange("2026-12"), {
    start: "2026-12-01",
    end: "2027-01-01",
  });
  assert.equal(monthRange("2026-00"), null);
  assert.equal(monthRange("2026-13"), null);
});

test("normalizeMonthInput trims valid months and rejects impossible months", () => {
  assert.equal(normalizeMonthInput(" 2026-07 "), "2026-07");
  assert.equal(normalizeMonthInput("2026-13"), null);
  assert.equal(normalizeMonthInput("2026-7"), null);
});
