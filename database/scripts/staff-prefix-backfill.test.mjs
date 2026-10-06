import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migrationSql = readFileSync(
  new URL("../migrations/029_staff_prefix_backfill.sql", import.meta.url),
  "utf8",
);

test("staff prefix backfill only links an exact unique active staff prefix", () => {
  assert.match(migrationSql, /matched_prefix\.name_th=TRIM\(t\.prefix\)/);
  assert.match(migrationSql, /person_type IN \('staff','all'\)/);
  assert.match(migrationSql, /HAVING COUNT\(\*\)=1/);
  assert.match(migrationSql, /t\.prefix_id IS NULL/);
  assert.doesNotMatch(migrationSql, /position_id|primary_department_id/);
});
