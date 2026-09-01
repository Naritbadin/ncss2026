import assert from "node:assert/strict";
import test from "node:test";

import { staffHomePathForRole } from "./staff-home.ts";

test("staff home paths stay consistent across login, navigation, and redirects", () => {
  assert.equal(staffHomePathForRole("admin"), "/teacher");
  assert.equal(staffHomePathForRole("teacher"), "/teacher");
  assert.equal(staffHomePathForRole("executive"), "/executive");
  assert.equal(staffHomePathForRole("trainee"), "/teacher");
});
