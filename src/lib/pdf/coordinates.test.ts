import assert from "node:assert/strict";
import test from "node:test";

import { fitTextToWidth } from "./coordinates.ts";

const measure = (value: string) => Array.from(value).length * 10;

test("fitTextToWidth preserves text that fits", () => {
  assert.equal(fitTextToWidth("ชื่อครู", 80, measure), "ชื่อครู");
});

test("fitTextToWidth truncates long text without exceeding the column", () => {
  const result = fitTextToWidth("ชื่อและนามสกุลที่ยาวมาก", 60, measure);

  assert.equal(result.endsWith("…"), true);
  assert.equal(measure(result) <= 60, true);
});

test("fitTextToWidth returns an empty value when even the ellipsis cannot fit", () => {
  assert.equal(fitTextToWidth("ข้อความ", 5, measure), "");
  assert.equal(fitTextToWidth("ข้อความ", 0, measure), "");
});
