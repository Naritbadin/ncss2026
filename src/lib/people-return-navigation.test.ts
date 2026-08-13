import assert from "node:assert/strict";
import test from "node:test";

import { normalizeAdminPeopleReturnTo } from "./people-return-navigation.ts";

test("people detail returns only to the filtered admin registry", () => {
  assert.equal(
    normalizeAdminPeopleReturnTo("/admin/people?type=students&q=07030&page=2"),
    "/admin/people?type=students&q=07030&page=2",
  );
  assert.equal(normalizeAdminPeopleReturnTo("/admin/people"), "/admin/people");
  assert.equal(normalizeAdminPeopleReturnTo("//evil.example/admin/people"), null);
  assert.equal(normalizeAdminPeopleReturnTo("/admin/passwords"), null);
});
