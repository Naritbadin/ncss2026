export type CalendarStaffRole = "admin" | "executive" | "teacher";

export function canManageCalendarEvent(
  role: CalendarStaffRole,
  userId: number,
  createdByUserId: number,
) {
  return role === "admin" || role === "executive" || userId === createdByUserId;
}

export function canManageSchoolCalendar(role: CalendarStaffRole) {
  return role === "admin" || role === "executive";
}
