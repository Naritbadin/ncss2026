import assert from "node:assert/strict";
import test from "node:test";

import { canViewIncomingDocument, mergeDefaultAssigneeIds } from "./incoming-document-access.ts";

test("managers can view any incoming document; staff need a document or linked-work assignment", () => {
  assert.equal(canViewIncomingDocument({ role: "admin", userId: 1, documentAssigneeIds: [], linkedWorkAssigneeIds: [] }), true);
  assert.equal(canViewIncomingDocument({ role: "executive", userId: 2, documentAssigneeIds: [], linkedWorkAssigneeIds: [] }), true);
  assert.equal(canViewIncomingDocument({ role: "teacher", userId: 3, documentAssigneeIds: [3], linkedWorkAssigneeIds: [] }), true);
  assert.equal(canViewIncomingDocument({ role: "trainee", userId: 4, documentAssigneeIds: [], linkedWorkAssigneeIds: [4] }), true);
  assert.equal(canViewIncomingDocument({ role: "teacher", userId: 5, documentAssigneeIds: [3], linkedWorkAssigneeIds: [4] }), false);
  assert.equal(canViewIncomingDocument({ role: "student", userId: 3, documentAssigneeIds: [3], linkedWorkAssigneeIds: [3] }), false);
});

test("creating work from an incoming document keeps its responsible people selected", () => {
  assert.deepEqual(mergeDefaultAssigneeIds([], [7, 9, 7]), [7, 9]);
  assert.deepEqual(mergeDefaultAssigneeIds([11], [7, 9]), [11]);
});
