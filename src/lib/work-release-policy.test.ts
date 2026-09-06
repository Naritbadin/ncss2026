import assert from "node:assert/strict";
import test from "node:test";
import { canViewIncomingDocument } from "./incoming-document-access.ts";
import { parseDocumentUrgency } from "./incoming-document-urgency.ts";
import { workActionFeedback } from "./work-action-feedback.ts";

test("group membership grants staff read access without granting student access", () => {
  const input = { userId: 5, documentAssigneeIds: [], linkedWorkAssigneeIds: [], isGroupMember: true };
  assert.equal(canViewIncomingDocument({ ...input, role: "teacher" }), true);
  assert.equal(canViewIncomingDocument({ ...input, role: "trainee" }), true);
  assert.equal(canViewIncomingDocument({ ...input, role: "student" }), false);
  assert.equal(canViewIncomingDocument({ ...input, role: "teacher", isGroupMember: false }), false);
});
test("document urgency has a safe default and rejects unknown values", () => {
  assert.equal(parseDocumentUrgency(null), "normal");
  assert.equal(parseDocumentUrgency("most_urgent"), "most_urgent");
  assert.throws(() => parseDocumentUrgency("__proto__"), /INVALID_DOCUMENT_URGENCY/);
});
test("safe action feedback explains quota failures and never returns raw database errors", async () => {
  const quota = await workActionFeedback(async () => { throw new Error("ATTACHMENT_TOO_MANY_FILES"); }, "done");
  assert.equal(quota.ok, false); assert.match(quota.message, /10 ไฟล์/);
  const unknown = await workActionFeedback(async () => { throw new Error("database password secret"); }, "done");
  assert.doesNotMatch(unknown.message, /password|secret/);
});
