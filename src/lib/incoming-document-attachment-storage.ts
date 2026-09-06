import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";
import { randomUUID } from "node:crypto";

import {
  incomingDocumentAttachmentKey,
  safeIncomingDocumentAttachmentKey,
} from "./incoming-document-attachments.ts";

export function incomingDocumentUploadRoot() {
  const configured = process.env.UPLOAD_ROOT?.trim()
    || (process.env.NODE_ENV === "production" ? "/opt/ncss2026/shared/uploads" : ".local/uploads");
  return isAbsolute(configured) ? resolve(configured) : resolve(process.cwd(), configured);
}

export function incomingDocumentAttachmentPath(storageKey: string) {
  if (!safeIncomingDocumentAttachmentKey(storageKey)) throw new Error("INVALID_ATTACHMENT_KEY");
  const root = incomingDocumentUploadRoot();
  const target = resolve(root, storageKey);
  if (!target.startsWith(`${root}\\`) && !target.startsWith(`${root}/`)) throw new Error("INVALID_ATTACHMENT_KEY");
  return target;
}

export function newIncomingDocumentAttachmentKey(documentId: number, extension: string) {
  return incomingDocumentAttachmentKey(documentId, randomUUID(), extension);
}

export async function writeIncomingDocumentAttachment(storageKey: string, bytes: Uint8Array) {
  const target = incomingDocumentAttachmentPath(storageKey);
  await mkdir(dirname(target), { recursive: true });
  const temporary = `${target}.tmp-${randomUUID()}`;
  try {
    await writeFile(temporary, bytes, { flag: "wx", mode: 0o600 });
    await rename(temporary, target);
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
}

export function readIncomingDocumentAttachment(storageKey: string) {
  return readFile(incomingDocumentAttachmentPath(storageKey));
}

export function deleteIncomingDocumentAttachment(storageKey: string | null | undefined) {
  if (!storageKey || !safeIncomingDocumentAttachmentKey(storageKey)) return Promise.reject(new Error("INVALID_ATTACHMENT_KEY"));
  return unlink(incomingDocumentAttachmentPath(storageKey)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}
