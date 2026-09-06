import assert from "node:assert/strict";
import test from "node:test";

import {
  attachmentExtension,
  detectIncomingDocumentFileType,
  incomingDocumentAttachmentKey,
  normalizeAttachmentFilename,
  validateIncomingDocumentAttachment,
} from "./incoming-document-attachments.ts";

function bytes(...values: number[]) {
  return new Uint8Array(values);
}

test("incoming-document attachment validation accepts PDF, Word and supported images by signature", () => {
  assert.equal(detectIncomingDocumentFileType(bytes(0x25, 0x50, 0x44, 0x46, 0x2d)), "application/pdf");
  assert.equal(detectIncomingDocumentFileType(bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)), null);
  assert.equal(detectIncomingDocumentFileType(bytes(0x50, 0x4b, 0x03, 0x04)), null);
  assert.equal(detectIncomingDocumentFileType(bytes(0xff, 0xd8, 0xff)), "image/jpeg");
  assert.equal(detectIncomingDocumentFileType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), "image/png");
  assert.equal(detectIncomingDocumentFileType(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50)), "image/webp");
});

test("attachment validation rejects a mismatched MIME type and oversized file", () => {
  assert.throws(
    () => validateIncomingDocumentAttachment({ bytes: bytes(0x25, 0x50, 0x44, 0x46, 0x2d), name: "memo.pdf", size: 5, type: "image/png" }),
    /ATTACHMENT_MIME_MISMATCH/,
  );
  assert.throws(
    () => validateIncomingDocumentAttachment({ bytes: bytes(0x25, 0x50, 0x44, 0x46, 0x2d), name: "memo.pdf", size: 10 * 1024 * 1024 + 1, type: "application/pdf" }),
    /ATTACHMENT_TOO_LARGE/,
  );
  assert.throws(
    () => validateIncomingDocumentAttachment({ bytes: bytes(0x25, 0x50, 0x44, 0x46, 0x2d), name: "memo.exe", size: 5, type: "application/pdf" }),
    /ATTACHMENT_EXTENSION_MISMATCH/,
  );
});

test("attachment keys and filenames stay safe and predictable", () => {
  assert.equal(normalizeAttachmentFilename("..\\หนังสือ\nรับ.pdf"), "หนังสือ รับ.pdf");
  assert.equal(attachmentExtension("application/vnd.openxmlformats-officedocument.wordprocessingml.document"), "docx");
  assert.match(incomingDocumentAttachmentKey(42, "123e4567-e89b-12d3-a456-426614174000", "pdf"), /^incoming-documents\/42\/123e4567-e89b-12d3-a456-426614174000\.pdf$/);
});
