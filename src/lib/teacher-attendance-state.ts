type ExistingAttendance = {
  status: string;
  timeIn: string | null;
};

export function teacherCheckInDecision(
  existing: ExistingAttendance | null,
  arrivalStatus: string,
) {
  if (!existing) return { kind: "create" as const, status: arrivalStatus };
  if (!existing.timeIn) return { kind: "replace" as const, status: arrivalStatus };
  return { kind: "already-recorded" as const, status: existing.status };
}
