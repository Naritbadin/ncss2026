import assert from "node:assert/strict";
import test from "node:test";

import { strictFormNumber } from "./form-values.ts";

test("strictFormNumber accepts zero and other numeric answers", () => {
  const formData = new FormData();
  formData.set("zero", "0");
  formData.set("two", "2");

  assert.equal(strictFormNumber(formData, "zero"), 0);
  assert.equal(strictFormNumber(formData, "two"), 2);
});

test("strictFormNumber rejects missing, blank, and non-numeric answers", () => {
  const formData = new FormData();
  formData.set("blank", " ");
  formData.set("text", "not-a-number");

  assert.ok(Number.isNaN(strictFormNumber(formData, "missing")));
  assert.ok(Number.isNaN(strictFormNumber(formData, "blank")));
  assert.ok(Number.isNaN(strictFormNumber(formData, "text")));
});
