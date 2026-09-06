import { basename, extname } from "node:path";
import { isWordBinary, isWordOpenXml } from "./office-document-validation.ts";

export const INCOMING_DOCUMENT_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
export const INCOMING_DOCUMENT_ATTACHMENT_MAX_FILES = 10;
export const INCOMING_DOCUMENT_ATTACHMENT_MAX_TOTAL_BYTES = 50 * 1024 * 1024;

export const incomingDocumentAttachmentMimeTypes = {
  "application/msword": "doc",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export type IncomingDocumentAttachmentMime = keyof typeof incomingDocumentAttachmentMimeTypes;

export function attachmentExtension(mimeType: string) {
  return incomingDocumentAttachmentMimeTypes[mimeType as IncomingDocumentAttachmentMime] ?? null;
}

export function detectIncomingDocumentFileType(bytes: Uint8Array): IncomingDocumentAttachmentMime | null {
  if (bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-") return "application/pdf";
  if (bytes[0] === 0xd0 && isWordBinary(bytes)) return "application/msword";
  if (bytes[0] === 0x50 && isWordOpenXml(bytes)) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

export function normalizeAttachmentFilename(value: string) {
  const normalized = basename(value).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/[\\/]+/g, " ").replace(/\s+/g, " ").trim();
  return (normalized || "เอกสารแนบ").slice(0, 255);
}

function filenameExtension(value: string) {
  return extname(normalizeAttachmentFilename(value)).slice(1).toLowerCase();
}

export function validateIncomingDocumentAttachment(input: {
  bytes: Uint8Array;
  name: string;
  size: number;
  type: string;
}) {
  if (!Number.isSafeInteger(input.size) || input.size < 1) throw new Error("ATTACHMENT_EMPTY");
  if (input.size > INCOMING_DOCUMENT_ATTACHMENT_MAX_BYTES) throw new Error("ATTACHMENT_TOO_LARGE");
  if (input.bytes.length !== input.size) throw new Error("ATTACHMENT_SIZE_MISMATCH");
  const detectedMime = detectIncomingDocumentFileType(input.bytes);
  if (!detectedMime) throw new Error("ATTACHMENT_UNSUPPORTED_TYPE");
  if (input.type && input.type !== detectedMime) throw new Error("ATTACHMENT_MIME_MISMATCH");
  const expectedExtension = attachmentExtension(detectedMime);
  const suppliedExtension = filenameExtension(input.name);
  if (suppliedExtension !== expectedExtension && !(expectedExtension === "jpg" && suppliedExtension === "jpeg")) {
    throw new Error("ATTACHMENT_EXTENSION_MISMATCH");
  }
  return { mimeType: detectedMime, extension: expectedExtension };
}

export function incomingDocumentAttachmentKey(documentId: number, id: string, extension: string) {
  if (!Number.isSafeInteger(documentId) || documentId <= 0 || !/^[a-f0-9-]{36}$/.test(id) || !/^(pdf|doc|docx|jpg|png|webp)$/.test(extension)) {
    throw new Error("INVALID_ATTACHMENT_KEY");
  }
  return `incoming-documents/${documentId}/${id}.${extension}`;
}

export function safeIncomingDocumentAttachmentKey(value: string) {
  return /^incoming-documents\/\d+\/[a-f0-9-]{36}\.(pdf|doc|docx|jpg|png|webp)$/.test(value);
}
