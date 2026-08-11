import type { StaffRole } from "@/lib/auth";

export type StudentCareScope = "all" | "advisee";
export type StudentCareWriteScope = "all" | "advisee" | "none";

export function studentCareScope(role: StaffRole): StudentCareScope {
  const scopes = {
    admin: "all",
    executive: "all",
    teacher: "advisee",
  } satisfies Record<StaffRole, StudentCareScope>;
  return scopes[role];
}

export function studentCareWriteScope(role: StaffRole): StudentCareWriteScope {
  if (role === "admin") return "all";
  if (role === "teacher") return "advisee";
  return "none";
}

export function canWriteStudentCare(role: StaffRole, isAdvisee = false) {
  const scope = studentCareWriteScope(role);
  return scope === "all" || (scope === "advisee" && isAdvisee);
}

export function canAccessStudentCareRecord(role: StaffRole, isAdvisee: boolean) {
  return studentCareScope(role) === "all" || isAdvisee;
}
