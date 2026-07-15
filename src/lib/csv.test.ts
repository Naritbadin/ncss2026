import assert from "node:assert/strict";
import test from "node:test";

import { csvDownloadResponse, parseCsv, toCsv } from "./csv.ts";

test("escapes spreadsheet formulas while preserving valid CSV quoting", () => {
  const csv = toCsv(["name", "value"], [["ผู้ใช้", "=HYPERLINK(\"https://example.test\")"], ["คำพูด", "a\"b"]]);

  assert.match(csv, /"'=HYPERLINK\(""https:\/\/example\.test""\)"/);
  assert.match(csv, /"a""b"/);
});

test("rejects duplicate headers and unterminated quoted fields", () => {
  assert.throws(() => parseCsv("name,name\na,b"), /DUPLICATE_CSV_HEADER/);
  assert.throws(() => parseCsv('name\n"missing end'), /INVALID_CSV_QUOTES/);
});

test("marks CSV downloads as private and non-cacheable", () => {
  const response = csvDownloadResponse("example", "students.csv");

  assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("content-disposition"), 'attachment; filename="students.csv"');
});
