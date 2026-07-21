import type { StaffRole } from "@/lib/auth";

export type StudentBirthDateScope = "all" | "advisee" | "none";

export function studentBirthDateScope(role: StaffRole): StudentBirthDateScope {
  if (role === "admin") return "all";
  if (role === "teacher") return "advisee";
  return "none";
}

export function canManageStudentBirthDate(role: StaffRole, isAdvisee = false) {
  const scope = studentBirthDateScope(role);
  return scope === "all" || (scope === "advisee" && isAdvisee);
}

export function isStudentBirthDateAllowed(birthDate: string, today: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(birthDate) && birthDate <= today;
}
