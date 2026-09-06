import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, rmdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deleteIncomingDocumentAttachment, incomingDocumentAttachmentPath } from "./incoming-document-attachment-storage.ts";

test("file deletion tolerates only missing files and propagates filesystem failures", async () => {
  const root = await mkdtemp(join(tmpdir(), "ncss-storage-test-"));
  const previous = process.env.UPLOAD_ROOT; process.env.UPLOAD_ROOT = root;
  const key = "incoming-documents/1/123e4567-e89b-12d3-a456-426614174000.pdf";
  try {
    await assert.doesNotReject(deleteIncomingDocumentAttachment(key));
    await mkdir(incomingDocumentAttachmentPath(key), { recursive: true });
    await assert.rejects(deleteIncomingDocumentAttachment(key));
    await rmdir(incomingDocumentAttachmentPath(key));
    await assert.rejects(deleteIncomingDocumentAttachment("../../escape"), /INVALID_ATTACHMENT_KEY/);
  } finally {
    if (previous === undefined) delete process.env.UPLOAD_ROOT; else process.env.UPLOAD_ROOT = previous;
    assert.ok(root.startsWith(join(tmpdir(), "ncss-storage-test-")));
    await rm(root, { recursive: true, force: true });
  }
});
