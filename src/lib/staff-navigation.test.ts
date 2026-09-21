import assert from "node:assert/strict";
import test from "node:test";

import { activeStaffNavigationHref } from "./staff-navigation.ts";

test("staff navigation selects the closest visible menu, never both work and archive", () => {
  assert.equal(activeStaffNavigationHref("/work/archive", ["/teacher", "/work", "/work/archive"]), "/work/archive");
  assert.equal(activeStaffNavigationHref("/admin/lifecycle/history", ["/admin", "/admin/lifecycle"]), "/admin/lifecycle");
  assert.equal(activeStaffNavigationHref("/admin/passwords", ["/teacher", "/admin"]), null);
  assert.equal(activeStaffNavigationHref("/admin", ["/teacher", "/admin"]), "/admin");
  assert.equal(activeStaffNavigationHref("/people/students/12", ["/people", "/reports/attendance"]), "/people");
});
