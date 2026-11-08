import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { RowDataPacket } from "mysql2";

import { db } from "@/lib/db";
import { staffHomePathForRole, type StaffRole } from "@/lib/staff-home";
import { studentPortalReadiness } from "@/lib/student-portal-access";
import { createSessionToken, readSessionToken } from "@/lib/session-token";
import { bangkokNow } from "@/lib/school-time";
import { traineePlacementState } from "@/lib/trainee-access";

export type { StaffRole } from "@/lib/staff-home";

const SESSION_COOKIE = "ncss_session";

export type CurrentUser = {
  id: number;
  accountType: "staff";
  username: string;
  prefix: string | null;
  firstname: string;
  lastname: string;
  employmentStatus: string | null;
  trainingStartsOn: string | null;
  trainingEndsOn: string | null;
  role: StaffRole;
};

export type CurrentStudent = {
  id: number;
  accountType: "student";
  studentId: number;
  username: string;
  prefix: string | null;
  firstname: string;
  lastname: string;
  role: "student";
};

export type CurrentSessionUser = CurrentUser | CurrentStudent;

type UserRow = RowDataPacket & CurrentUser & {
  employment_status: string | null;
  training_starts_on: string | null;
  training_ends_on: string | null;
  session_version: number;
};

type StudentAccountRow = RowDataPacket & {
  current_status_code: string | null;
  has_active_enrollment: number;
  id: number;
  student_id: number;
  username: string;
  prefix: string | null;
  firstname: string;
  lastname: string;
  legacy_status: string | null;
  locked_at: string | null;
  session_version: number;
};

function sessionSecret() {
  const secret = process.env.AUTH_SECRET;

  if (!secret) {
    throw new Error("AUTH_SECRET is required");
  }

  return secret;
}

const getUserById = cache(async (userId: number) => {
  const [rows] = await db.execute<UserRow[]>(
    `SELECT u.id,u.username,u.prefix,u.firstname,u.lastname,u.role,u.session_version,
            t.employment_status,
            DATE_FORMAT(t.training_starts_on,'%Y-%m-%d') training_starts_on,
            DATE_FORMAT(t.training_ends_on,'%Y-%m-%d') training_ends_on
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
     WHERE u.id = :userId
      AND u.deleted_at IS NULL
     LIMIT 1`,
    { userId },
  );

  return rows[0] ?? null;
});

const getStudentAccountById = cache(async (accountId: number) => {
  const [rows] = await db.execute<StudentAccountRow[]>(
    `SELECT
        sa.id,
        sa.student_id,
        sa.username,
        sa.session_version,
        DATE_FORMAT(sa.locked_at,'%Y-%m-%d %H:%i:%s') locked_at,
        s.prefix,
        s.firstname,
        s.lastname,
        s.current_status_code,
        s.status legacy_status,
        EXISTS(
          SELECT 1
          FROM student_enrollments se
          INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
          WHERE se.student_id=s.id AND se.status='กำลังศึกษา'
        ) has_active_enrollment
     FROM student_accounts sa
     INNER JOIN students s ON s.id = sa.student_id
     WHERE sa.id = :accountId
      AND s.deleted_at IS NULL
     LIMIT 1`,
    { accountId },
  );

  const account = rows[0];
  if (!account) return null;
  return studentPortalReadiness({
    currentStatusCode: account.current_status_code,
    hasActiveEnrollment: Boolean(account.has_active_enrollment),
    legacyStatus: account.legacy_status,
    lockedAt: account.locked_at,
  }) === "ready" ? account : null;
});

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const session = readSessionToken(cookieStore.get(SESSION_COOKIE)?.value, sessionSecret());

  if (!session) {
    return null;
  }

  if (session.accountType === "student") {
    const account = await getStudentAccountById(session.userId);

    if (!account || account.session_version !== session.sessionVersion) {
      return null;
    }

    return {
      id: account.id,
      accountType: "student" as const,
      studentId: account.student_id,
      username: account.username,
      prefix: account.prefix,
      firstname: account.firstname,
      lastname: account.lastname,
      role: "student" as const,
    };
  }

  const user = await getUserById(session.userId);

  if (!user || user.session_version !== session.sessionVersion) {
    return null;
  }

  return {
    id: user.id,
    accountType: "staff" as const,
    username: user.username,
    prefix: user.prefix,
    firstname: user.firstname,
    lastname: user.lastname,
    employmentStatus: user.employment_status ? String(user.employment_status) : null,
    trainingStartsOn: user.training_starts_on ? String(user.training_starts_on) : null,
    trainingEndsOn: user.training_ends_on ? String(user.training_ends_on) : null,
    role: user.role,
  };
}

export async function setSession(
  userId: number,
  sessionVersion: number,
  accountType: "staff" | "student" = "staff",
  remember?: boolean,
) {
  const cookieStore = await cookies();
  const currentSession = readSessionToken(cookieStore.get(SESSION_COOKIE)?.value, sessionSecret());
  const pushDeviceToken = cookieStore.get("ncss_push_device")?.value;
  if (pushDeviceToken && (currentSession?.userId !== userId || currentSession?.accountType !== accountType)) {
    await db.execute(`UPDATE push_subscriptions SET disabled_at=NOW() WHERE device_token=:token`, { token: pushDeviceToken });
    cookieStore.delete("ncss_push_device");
  }
  const session = createSessionToken({
    accountType,
    remember: remember ?? currentSession?.remember ?? false,
    secret: sessionSecret(),
    sessionVersion,
    userId,
  });
  cookieStore.set(SESSION_COOKIE, session.value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: session.maxAgeSeconds,
    path: "/",
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  const pushDeviceToken = cookieStore.get("ncss_push_device")?.value;
  try {
    if (pushDeviceToken) {
      await db.execute(`UPDATE push_subscriptions SET disabled_at=NOW() WHERE device_token=:token`, { token: pushDeviceToken });
    }
  } finally {
    cookieStore.delete("ncss_push_device");
    cookieStore.delete(SESSION_COOKIE);
  }
}

export async function requireUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

export async function requireRole(roles: StaffRole[]) {
  const user = await requireUser();

  if (user.accountType === "student") {
    redirect("/student");
  }

  if (!roles.includes(user.role)) {
    redirect(staffHomePathForRole(user.role));
  }

  if (user.employmentStatus && user.employmentStatus !== "ปฏิบัติงาน") {
    redirect("/inactive");
  }

  if (user.role === "trainee" && traineePlacementState({
    startsOn: user.trainingStartsOn,
    endsOn: user.trainingEndsOn,
    today: bangkokNow().date,
  }) !== "active") {
    redirect("/inactive");
  }

  return user;
}

export async function requireStudent() {
  const user = await requireUser();

  if (user.accountType !== "student") {
    redirect(staffHomePathForRole(user.role));
  }

  return user;
}

export async function requireStudentReady() {
  return requireStudent();
}
