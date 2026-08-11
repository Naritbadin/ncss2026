import type { StaffRole } from "@/lib/auth";

export function canAccessSensitiveStudentProfile(role: StaffRole, isAdvisee: boolean) {
  return role !== "teacher" || isAdvisee;
}
