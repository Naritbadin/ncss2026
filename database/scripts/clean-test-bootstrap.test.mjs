import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { assertCleanTestDatabaseUrl } from "./bootstrap-clean-test-database.mjs";

const baselinePath = new URL("../baseline/legacy-test-baseline.sql", import.meta.url);

test("clean test baseline is additive and provides every pre-migration table", () => {
  const sql = readFileSync(baselinePath, "utf8");

  assert.doesNotMatch(sql, /\b(?:DROP|TRUNCATE|DELETE)\b/i);
  for (const table of ["users", "students", "teacher_attendance", "student_attendance"]) {
    assert.match(sql, new RegExp(`CREATE\\s+TABLE\\s+${table}\\b`, "i"));
  }
});

test("clean bootstrap only accepts explicitly named test databases", () => {
  assert.equal(
    assertCleanTestDatabaseUrl("mysql://user:secret@127.0.0.1/ncss2026_test").databaseName,
    "ncss2026_test",
  );
  assert.throws(
    () => assertCleanTestDatabaseUrl("mysql://user:secret@127.0.0.1/ncss2026_prod"),
    /does not end with _test/,
  );
});
