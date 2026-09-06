import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";

import { migrations } from "./migration-manifest.mjs";

test("migration manifest is sequential and every source and runner exists", () => {
  assert.deepEqual(
    migrations.map((migration) => migration.version),
    Array.from({ length: migrations.length }, (_, index) => String(index + 1).padStart(3, "0")),
  );

  for (const migration of migrations) {
    assert.equal(existsSync(migration.source), true, `missing ${migration.source}`);
    assert.equal(existsSync(migration.runner), true, `missing ${migration.runner}`);
  }
});
