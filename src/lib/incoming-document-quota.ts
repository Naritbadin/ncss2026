import { INCOMING_DOCUMENT_ATTACHMENT_MAX_FILES, INCOMING_DOCUMENT_ATTACHMENT_MAX_TOTAL_BYTES } from "./incoming-document-attachments.ts";

export function assertIncomingAttachmentQuota(existing: { count: number; bytes: number }, newSizes: readonly number[]) {
  // Existing legacy over-quota documents remain editable, but cannot grow.
  if (!newSizes.length) return;
  if (existing.count + newSizes.length > INCOMING_DOCUMENT_ATTACHMENT_MAX_FILES) throw new Error("ATTACHMENT_TOO_MANY_FILES");
  if (existing.bytes + newSizes.reduce((sum, size) => sum + size, 0) > INCOMING_DOCUMENT_ATTACHMENT_MAX_TOTAL_BYTES) throw new Error("ATTACHMENT_TOTAL_TOO_LARGE");
}
