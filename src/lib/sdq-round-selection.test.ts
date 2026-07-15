import assert from "node:assert/strict";
import test from "node:test";

import { selectVisibleSdqRound } from "./sdq-round-selection.ts";

const rounds = [
  { id: 22, isCurrent: true, name: "รอบปัจจุบัน" },
  { id: 21, isCurrent: false, name: "รอบก่อนหน้า" },
];

test("uses an explicitly requested visible historical round", () => {
  assert.equal(selectVisibleSdqRound(rounds, 21)?.id, 21);
});

test("falls back to the current round when the requested id is not visible", () => {
  assert.equal(selectVisibleSdqRound(rounds, 999)?.id, 22);
});

test("falls back to the newest visible round and handles an empty list", () => {
  assert.equal(selectVisibleSdqRound([{ id: 20, isCurrent: false, name: "รอบล่าสุด" }], null)?.id, 20);
  assert.equal(selectVisibleSdqRound([], null), null);
});
