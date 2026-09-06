import type { StaffSystemRole } from "./staff-role.ts";

export function canViewIncomingDocument(input: {
  documentAssigneeIds: readonly number[];
  linkedWorkAssigneeIds: readonly number[];
  role: StaffSystemRole | "student";
  userId: number;
  isGroupMember?: boolean;
}) {
  if (input.role === "admin" || input.role === "executive") return true;
  if (input.role !== "teacher" && input.role !== "trainee") return false;
  return Boolean(input.isGroupMember) || input.documentAssigneeIds.includes(input.userId) || input.linkedWorkAssigneeIds.includes(input.userId);
}

export function mergeDefaultAssigneeIds(selectedIds: readonly number[], defaultIds: readonly number[]) {
  if (selectedIds.length) return [...new Set(selectedIds)];
  return [...new Set(defaultIds)];
}
