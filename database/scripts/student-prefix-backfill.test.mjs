import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migrationSql = readFileSync(
  new URL("../migrations/031_student_prefix_backfill.sql", import.meta.url),
  "utf8",
);

test("student prefix backfill links only an exact unique active student prefix", () => {
  assert.match(migrationSql, /matched_prefix\.name_th=TRIM\(s\.prefix\)/);
  assert.match(migrationSql, /person_type IN \('student','all'\)/);
  assert.match(migrationSql, /HAVING COUNT\(\*\)=1/);
  assert.match(migrationSql, /s\.prefix_id IS NULL/);
  assert.match(migrationSql, /s\.deleted_at IS NULL/);
  assert.doesNotMatch(migrationSql, /birth_date|current_status_code|student_enrollments/);
});
