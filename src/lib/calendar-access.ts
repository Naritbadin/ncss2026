export type CalendarStaffRole = "admin" | "executive" | "teacher" | "trainee";

export function canManageCalendarEvent(
  role: CalendarStaffRole,
  userId: number,
  createdByUserId: number,
) {
  return role === "admin" || role === "executive" || (role === "teacher" && userId === createdByUserId);
}

export function canManageSchoolCalendar(role: CalendarStaffRole) {
  return role === "admin" || role === "executive";
}
