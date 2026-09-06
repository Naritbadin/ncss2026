import { hasTeacherPermissions, type StaffSystemRole } from "./staff-role.ts";

export type CalendarStaffRole = StaffSystemRole;

export function canManageCalendarEvent(
  role: CalendarStaffRole,
  userId: number,
  createdByUserId: number,
) {
  return role === "admin" || role === "executive" || (hasTeacherPermissions(role) && userId === createdByUserId);
}

export function canManageSchoolCalendar(role: CalendarStaffRole) {
  return role === "admin" || role === "executive";
}
