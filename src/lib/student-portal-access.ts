export type StudentPortalReadiness = "inactive" | "locked" | "not-enrolled" | "ready";

export function studentPortalReadiness({
  currentStatusCode,
  hasActiveEnrollment,
  legacyStatus,
  lockedAt,
}: {
  currentStatusCode: string | null;
  hasActiveEnrollment: boolean;
  legacyStatus: string | null;
  lockedAt: string | null;
}): StudentPortalReadiness {
  const isStudying = currentStatusCode === "studying"
    || (currentStatusCode === null && legacyStatus === "กำลังศึกษา");

  if (!isStudying) return "inactive";
  if (lockedAt) return "locked";
  if (!hasActiveEnrollment) return "not-enrolled";
  return "ready";
}
