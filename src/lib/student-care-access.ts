import type { StaffRole } from "@/lib/auth";

export type StudentCareScope = "all" | "advisee";

export function studentCareScope(role: StaffRole): StudentCareScope {
  return role === "teacher" ? "advisee" : "all";
}

export function canWriteStudentCare(role: StaffRole) {
  return role === "admin" || role === "teacher";
}

export function canAccessStudentCareRecord(role: StaffRole, isAdvisee: boolean) {
  return studentCareScope(role) === "all" || isAdvisee;
}
