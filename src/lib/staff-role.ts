import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";

export type StaffSystemRole = "admin" | "teacher" | "executive" | "trainee";

export function hasTeacherPermissions(role: StaffSystemRole) {
  return role === "teacher" || role === "trainee";
}

export function isEligibleClassroomAdvisor(
  role: StaffSystemRole,
  employmentStatus: string | null,
  isTeacherDeleted: boolean,
) {
  return !isTeacherDeleted
    && (employmentStatus === null || employmentStatus === "ปฏิบัติงาน");
}

export function wouldRemoveLastActiveAdmin(
  currentRole: StaffSystemRole,
  nextRole: StaffSystemRole,
  currentEmploymentStatus: string,
  nextEmploymentStatus: string,
  activeAdminCount: number,
) {
  const isCurrentlyActiveAdmin = currentRole === "admin" && currentEmploymentStatus === "ปฏิบัติงาน";
  const willRemainActiveAdmin = nextRole === "admin" && nextEmploymentStatus === "ปฏิบัติงาน";
  return isCurrentlyActiveAdmin && !willRemainActiveAdmin && activeAdminCount <= 1;
}

export async function assertStaffAccessChangeKeepsAdmin(
  connection: PoolConnection,
  currentRole: StaffSystemRole,
  nextRole: StaffSystemRole,
  currentEmploymentStatus: string,
  nextEmploymentStatus: string,
) {
  if (
    currentRole !== "admin"
    || currentEmploymentStatus !== "ปฏิบัติงาน"
    || (nextRole === "admin" && nextEmploymentStatus === "ปฏิบัติงาน")
  ) {
    return;
  }

  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT u.id
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
     WHERE u.role='admin' AND u.deleted_at IS NULL
      AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
     FOR UPDATE`,
  );

  if (wouldRemoveLastActiveAdmin(
    currentRole,
    nextRole,
    currentEmploymentStatus,
    nextEmploymentStatus,
    rows.length,
  )) {
    throw new Error("LAST_ADMIN_REQUIRED");
  }
}
