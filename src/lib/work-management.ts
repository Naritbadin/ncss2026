import type { StaffSystemRole } from "./staff-role.ts";

export const workItemStatuses = ["in_progress", "completed"] as const;
export type WorkItemStatus = (typeof workItemStatuses)[number];
export type WorkItemSurface = "home" | "calendar" | "archive";
export type WorkSchedule = {
  endDate: string;
  endTime: string | null;
  startDate: string;
  startTime: string | null;
};

export function canManageWorkGroups(role: StaffSystemRole) {
  return role === "admin";
}

export function canManageIncomingDocuments(role: StaffSystemRole) {
  return role === "admin" || role === "executive";
}

export function canManageWorkItems(role: StaffSystemRole) {
  return role === "admin" || role === "executive";
}

export function canViewWorkItem(
  role: StaffSystemRole,
  userId: number,
  assigneeUserIds: readonly number[],
) {
  return canManageWorkItems(role) || assigneeUserIds.includes(userId);
}

export function assertWorkItemTransition(
  currentStatus: WorkItemStatus,
  nextStatus: WorkItemStatus,
) {
  if (
    !workItemStatuses.includes(currentStatus) ||
    !workItemStatuses.includes(nextStatus)
  ) {
    throw new Error("INVALID_WORK_STATUS");
  }
}

export function shouldShowWorkItem(
  workItem: { isHidden: boolean; showOnCalendar: boolean },
  surface: WorkItemSurface,
) {
  if (surface === "archive") return true;
  if (workItem.isHidden) return false;
  return surface === "home" || workItem.showOnCalendar;
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateWorkSchedule(schedule: WorkSchedule) {
  if (
    !datePattern.test(schedule.startDate) ||
    !datePattern.test(schedule.endDate) ||
    schedule.endDate < schedule.startDate
  ) {
    throw new Error("INVALID_WORK_DATE_RANGE");
  }

  if (
    (schedule.startTime !== null && !timePattern.test(schedule.startTime)) ||
    (schedule.endTime !== null && !timePattern.test(schedule.endTime)) ||
    (schedule.startDate === schedule.endDate &&
      schedule.startTime !== null &&
      schedule.endTime !== null &&
      schedule.endTime < schedule.startTime)
  ) {
    throw new Error("INVALID_WORK_TIME_RANGE");
  }

  return schedule;
}
