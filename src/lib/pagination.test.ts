import assert from "node:assert/strict";
import test from "node:test";

import { clampPage, pageCount, pageOffset, pageParam } from "./pagination.ts";

test("normalizes invalid and excessive page values", () => {
  assert.equal(pageParam("abc"), 1);
  assert.equal(pageParam("0"), 1);
  assert.equal(pageParam("3"), 3);
  assert.equal(clampPage(99, 51, 25), 3);
  assert.equal(clampPage(2, 0, 25), 1);
});

test("calculates stable page counts and offsets", () => {
  assert.equal(pageCount(0, 25), 1);
  assert.equal(pageCount(50, 25), 2);
  assert.equal(pageCount(51, 25), 3);
  assert.equal(pageOffset(3, 25), 50);
});
