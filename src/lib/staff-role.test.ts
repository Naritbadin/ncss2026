import assert from "node:assert/strict";
import test from "node:test";

import { wouldRemoveLastActiveAdmin } from "./staff-role.ts";

test("wouldRemoveLastActiveAdmin protects the final usable administrator", () => {
  assert.equal(wouldRemoveLastActiveAdmin("admin", "teacher", "ปฏิบัติงาน", "ปฏิบัติงาน", 1), true);
  assert.equal(wouldRemoveLastActiveAdmin("admin", "admin", "ปฏิบัติงาน", "ลาออก", 1), true);
  assert.equal(wouldRemoveLastActiveAdmin("admin", "executive", "ปฏิบัติงาน", "ปฏิบัติงาน", 2), false);
  assert.equal(wouldRemoveLastActiveAdmin("teacher", "executive", "ปฏิบัติงาน", "ปฏิบัติงาน", 1), false);
  assert.equal(wouldRemoveLastActiveAdmin("admin", "admin", "ปฏิบัติงาน", "ปฏิบัติงาน", 1), false);
  assert.equal(wouldRemoveLastActiveAdmin("admin", "teacher", "ลาออก", "ลาออก", 0), false);
});
