import type { StaffRole } from "@/lib/auth";

export function canAccessSensitiveStudentProfile(role: StaffRole) {
  const access = {
    admin: true,
    executive: true,
    teacher: true,
    trainee: true,
  } satisfies Record<StaffRole, boolean>;
  return access[role];
}
