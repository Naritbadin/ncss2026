import type { StaffRole } from "@/lib/auth";
import { hasTeacherPermissions } from "./staff-role.ts";

export type StudentCareScope = "all" | "advisee" | "none";
export type StudentCareWriteScope = "all" | "advisee" | "none";

export function studentCareScope(role: StaffRole): StudentCareScope {
  const scopes = {
    admin: "all",
    executive: "all",
    teacher: "all",
    trainee: "all",
  } satisfies Record<StaffRole, StudentCareScope>;
  return scopes[role];
}

export function studentCareWriteScope(role: StaffRole): StudentCareWriteScope {
  if (role === "admin") return "all";
  if (hasTeacherPermissions(role)) return "advisee";
  return "none";
}

export function canWriteStudentCare(role: StaffRole, isAdvisee = false) {
  const scope = studentCareWriteScope(role);
  return scope === "all" || (scope === "advisee" && isAdvisee);
}

export function canAccessStudentCareRecord(role: StaffRole, isAdvisee: boolean) {
  const scope = studentCareScope(role);
  return scope === "all" || (scope === "advisee" && isAdvisee);
}
