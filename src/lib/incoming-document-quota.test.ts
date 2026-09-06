import assert from "node:assert/strict";
import test from "node:test";
import { assertIncomingAttachmentQuota } from "./incoming-document-quota.ts";

test("appending files enforces the entire document quota, not just one request", () => {
  assert.throws(() => assertIncomingAttachmentQuota({ count: 10, bytes: 100 }, [10]), /ATTACHMENT_TOO_MANY_FILES/);
  assert.throws(() => assertIncomingAttachmentQuota({ count: 5, bytes: 49 * 1024 * 1024 }, [2 * 1024 * 1024]), /ATTACHMENT_TOTAL_TOO_LARGE/);
  assert.doesNotThrow(() => assertIncomingAttachmentQuota({ count: 9, bytes: 40 * 1024 * 1024 }, [10 * 1024 * 1024]));
  assert.doesNotThrow(() => assertIncomingAttachmentQuota({ count: 12, bytes: 60 * 1024 * 1024 }, []));
});
