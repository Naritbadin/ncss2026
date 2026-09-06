import { mkdir, statfs as fsStatfs } from "node:fs/promises";

import { incomingDocumentUploadRoot } from "./incoming-document-attachment-storage.ts";

/**
 * Keep a safety margin for the shared upload volume.  The application must
 * stop accepting new files before the volume is completely full so that
 * existing profile images, attachments, logs, and database operations remain
 * usable.
 */
export const UPLOAD_STORAGE_MIN_FREE_BYTES = 30 * 1024 * 1024 * 1024;

export type UploadStorageStatus = "ready" | "low_space" | "unavailable";

export type UploadStorageHealth = {
  freeBytes: number | null;
  minFreeBytes: number;
  ok: boolean;
  status: UploadStorageStatus;
  totalBytes: number | null;
};

function finiteNonNegative(value: number | bigint | null | undefined) {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) && numberValue >= 0 ? numberValue : null;
}

export function evaluateUploadStorage(input: {
  freeBytes: number | null;
  minFreeBytes?: number;
  totalBytes: number | null;
}): UploadStorageHealth {
  const minFreeBytes = input.minFreeBytes ?? UPLOAD_STORAGE_MIN_FREE_BYTES;
  const validMinimum = Number.isFinite(minFreeBytes) && minFreeBytes >= 0
    ? minFreeBytes
    : UPLOAD_STORAGE_MIN_FREE_BYTES;

  if (
    input.freeBytes === null
    || !Number.isFinite(input.freeBytes)
    || input.freeBytes < 0
    || input.totalBytes === null
    || !Number.isFinite(input.totalBytes)
    || input.totalBytes < 0
  ) {
    return {
      freeBytes: null,
      minFreeBytes: validMinimum,
      ok: false,
      status: "unavailable",
      totalBytes: null,
    };
  }

  const status = input.freeBytes < validMinimum ? "low_space" : "ready";
  return {
    freeBytes: input.freeBytes,
    minFreeBytes: validMinimum,
    ok: status === "ready",
    status,
    totalBytes: input.totalBytes,
  };
}

export function uploadStorageCanAccept(
  health: UploadStorageHealth,
  requiredBytes = 0,
) {
  const required = Number.isFinite(requiredBytes) && requiredBytes >= 0 ? requiredBytes : 0;
  return health.ok
    && health.freeBytes !== null
    && health.freeBytes - required >= health.minFreeBytes;
}

export async function getUploadStorageHealth(): Promise<UploadStorageHealth> {
  const root = incomingDocumentUploadRoot();
  try {
    // The deployment creates this directory, but creating it here also keeps
    // first-run local development and health checks deterministic.
    await mkdir(root, { recursive: true });
    const stats = await fsStatfs(root);
    const blockSize = finiteNonNegative(stats.bsize);
    const freeBlocks = finiteNonNegative(stats.bavail);
    const totalBlocks = finiteNonNegative(stats.blocks);
    if (blockSize === null || freeBlocks === null || totalBlocks === null) {
      return evaluateUploadStorage({ freeBytes: null, totalBytes: null });
    }
    return evaluateUploadStorage({
      freeBytes: freeBlocks * blockSize,
      totalBytes: totalBlocks * blockSize,
    });
  } catch {
    return evaluateUploadStorage({ freeBytes: null, totalBytes: null });
  }
}

export async function assertUploadStorageCapacity(requiredBytes = 0) {
  const health = await getUploadStorageHealth();
  if (!uploadStorageCanAccept(health, requiredBytes)) {
    throw new Error(health.status === "unavailable"
      ? "ATTACHMENT_STORAGE_UNAVAILABLE"
      : "ATTACHMENT_STORAGE_LOW");
  }
  return health;
}
