import assert from "node:assert/strict";
import test from "node:test";

import {
  optionalCitizenId,
  optionalDate,
  optionalDecimal,
  optionalEmail,
  optionalInteger,
  optionalPhone,
  optionalText,
  requiredPositiveInteger,
  requiredText,
} from "./form-validation.ts";

test("optional values preserve an intentional blank", () => {
  assert.equal(optionalText("  ", "NAME", 20), null);
  assert.equal(optionalDate("", "BIRTH_DATE"), null);
  assert.equal(optionalDecimal("", "WEIGHT", { min: 1, max: 999.99 }), null);
  assert.equal(optionalInteger(null, "COUNT", { min: 0, max: 255 }), null);
});

test("text validation trims values and enforces required and maximum length", () => {
  assert.equal(requiredText("  สมชาย  ", "FIRSTNAME", 100), "สมชาย");
  assert.throws(() => requiredText("", "FIRSTNAME", 100), /INVALID_FIRSTNAME/);
  assert.throws(() => optionalText("1234", "CODE", 3), /INVALID_CODE/);
});

test("integer validation rejects malformed and out-of-range values instead of returning null", () => {
  assert.equal(requiredPositiveInteger("7", "ID"), 7);
  assert.equal(optionalInteger("0", "COUNT", { min: 0, max: 255 }), 0);
  assert.throws(() => optionalInteger("abc", "COUNT", { min: 0, max: 255 }), /INVALID_COUNT/);
  assert.throws(() => optionalInteger("256", "COUNT", { min: 0, max: 255 }), /INVALID_COUNT/);
});

test("decimal validation enforces sign, scale, and database range", () => {
  assert.equal(optionalDecimal("12.50", "SALARY", { min: 0, max: 99_999_999.99, maxDecimals: 2 }), 12.5);
  assert.equal(optionalDecimal("-6.1234567", "LATITUDE", { min: -90, max: 90, maxDecimals: 7 }), -6.1234567);
  assert.equal(optionalDecimal("๑๖.๑๒๓๔๕๖๗", "LATITUDE", { min: -90, max: 90, maxDecimals: 7 }), 16.1234567);
  assert.equal(optionalDecimal("16,1234567", "LATITUDE", { min: -90, max: 90, maxDecimals: 7 }), 16.1234567);
  assert.throws(
    () => optionalDecimal("12.345", "SALARY", { min: 0, max: 99_999_999.99, maxDecimals: 2 }),
    /INVALID_SALARY/,
  );
  assert.throws(
    () => optionalDecimal("91", "LATITUDE", { min: -90, max: 90, maxDecimals: 7 }),
    /INVALID_LATITUDE/,
  );
});

test("date validation accepts Buddhist years and rejects impossible nonblank dates", () => {
  assert.equal(optionalDate("2569-05-15", "BIRTH_DATE"), "2026-05-15");
  assert.throws(() => optionalDate("2569-02-30", "BIRTH_DATE"), /INVALID_BIRTH_DATE/);
});

test("identity and contact validation rejects malformed nonblank values", () => {
  assert.equal(optionalCitizenId("1234567890123", "CITIZEN_ID"), "1234567890123");
  assert.equal(optionalEmail("USER@Example.COM", "EMAIL"), "user@example.com");
  assert.equal(optionalPhone("+66 81-234-5678", "PHONE"), "+66 81-234-5678");
  assert.throws(() => optionalCitizenId("123", "CITIZEN_ID"), /INVALID_CITIZEN_ID/);
  assert.throws(() => optionalEmail("missing-at.example.com", "EMAIL"), /INVALID_EMAIL/);
  assert.throws(() => optionalPhone("phone-number", "PHONE"), /INVALID_PHONE/);
});
