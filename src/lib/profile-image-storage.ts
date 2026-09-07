import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";

import { safeProfileImageStorageKey } from "./profile-image-policy.ts";

export function profileImageUploadRoot() {
  const configured = process.env.UPLOAD_ROOT?.trim()
    || (process.env.NODE_ENV === "production" ? "/opt/ncss2026/shared/uploads" : ".local/uploads");
  return isAbsolute(configured) ? resolve(configured) : resolve(process.cwd(), configured);
}

export function profileImagePath(storageKey: string) {
  if (!safeProfileImageStorageKey(storageKey)) throw new Error("INVALID_PROFILE_IMAGE_KEY");
  const root = profileImageUploadRoot();
  const target = resolve(root, storageKey);
  if (!target.startsWith(`${root}\\`) && !target.startsWith(`${root}/`)) {
    throw new Error("INVALID_PROFILE_IMAGE_KEY");
  }
  return target;
}

export async function writeProfileImage(storageKey: string, bytes: Buffer) {
  const target = profileImagePath(storageKey);
  const temporary = `${target}.tmp`;
  await mkdir(dirname(target), { recursive: true });
  await writeFile(temporary, bytes, { flag: "wx", mode: 0o600 });
  await rename(temporary, target);
}

export function readProfileImage(storageKey: string) {
  return readFile(profileImagePath(storageKey));
}

export async function deleteProfileImage(storageKey: string | null | undefined) {
  if (!storageKey || !safeProfileImageStorageKey(storageKey)) return;
  await unlink(profileImagePath(storageKey)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}
