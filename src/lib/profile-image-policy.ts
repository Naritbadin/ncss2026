import type { StaffSystemRole } from "./staff-role.ts";

export const PROFILE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const REMOVED_PROFILE_IMAGE_MARKER = "__removed__";
export type ProfileImagePersonType = "staff" | "student";

export function detectSupportedImageSignature(bytes: Uint8Array) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg" as const;
  }
  if (
    bytes.length >= 8
    && bytes[0] === 0x89
    && bytes[1] === 0x50
    && bytes[2] === 0x4e
    && bytes[3] === 0x47
    && bytes[4] === 0x0d
    && bytes[5] === 0x0a
    && bytes[6] === 0x1a
    && bytes[7] === 0x0a
  ) {
    return "image/png" as const;
  }
  if (
    bytes.length >= 12
    && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF"
    && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp" as const;
  }
  return null;
}

export function safeProfileImageStorageKey(value: string) {
  return /^(staff|students)\/\d+-[a-f0-9]{32}\.webp$/.test(value);
}

export function profileImageUploadAccess(input: {
  actorId: number;
  isAdvisee: boolean;
  personId: number;
  personType: ProfileImagePersonType;
  role: StaffSystemRole;
}) {
  if (input.role === "admin") return true;
  if (input.role !== "teacher" && input.role !== "trainee") return false;
  if (input.personType === "staff") return input.actorId === input.personId;
  return input.isAdvisee;
}
