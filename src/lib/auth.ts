import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { RowDataPacket } from "mysql2";

import { db } from "@/lib/db";
import { staffHomePathForRole, type StaffRole } from "@/lib/staff-home";
import { studentPortalReadiness } from "@/lib/student-portal-access";

export type { StaffRole } from "@/lib/staff-home";

const SESSION_COOKIE = "ncss_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;

export type CurrentUser = {
  id: number;
  accountType: "staff";
  username: string;
  prefix: string | null;
  firstname: string;
  lastname: string;
  employmentStatus: string | null;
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

function signPayload(payload: string) {
  return createHmac("sha256", sessionSecret()).update(payload).digest("hex");
}

function encodeSession(
  userId: number,
  sessionVersion: number,
  accountType: "staff" | "student",
) {
  const payload = Buffer.from(
    JSON.stringify({
      accountType,
      userId,
      sessionVersion,
      issuedAt: Date.now(),
    }),
    "utf8",
  ).toString("base64url");
  const signature = signPayload(payload);

  return `${payload}.${signature}`;
}

function decodeSession(value?: string) {
  try {
    if (!value) {
      return null;
    }

    const [payload, signature] = value.split(".");

    if (!payload || !signature) {
      return null;
    }

    const expected = signPayload(payload);
    const expectedBuffer = Buffer.from(expected, "hex");
    const signatureBuffer = Buffer.from(signature, "hex");

    if (
      expectedBuffer.length !== signatureBuffer.length ||
      !timingSafeEqual(expectedBuffer, signatureBuffer)
    ) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));

    if (
      typeof decoded.userId !== "number" ||
      typeof decoded.sessionVersion !== "number" ||
      typeof decoded.issuedAt !== "number" ||
      (decoded.accountType &&
        decoded.accountType !== "staff" &&
        decoded.accountType !== "student") ||
      Date.now() - decoded.issuedAt > SESSION_MAX_AGE_SECONDS * 1000
    ) {
      return null;
    }

    return {
      accountType: (decoded.accountType ?? "staff") as "staff" | "student",
      userId: decoded.userId as number,
      sessionVersion: decoded.sessionVersion as number,
    };
  } catch {
    return null;
  }
}

const getUserById = cache(async (userId: number) => {
  const [rows] = await db.execute<UserRow[]>(
    `SELECT u.id,u.username,u.prefix,u.firstname,u.lastname,u.role,u.session_version,
            t.employment_status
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
  const session = decodeSession(cookieStore.get(SESSION_COOKIE)?.value);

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
    role: user.role,
  };
}

export async function setSession(
  userId: number,
  sessionVersion: number,
  accountType: "staff" | "student" = "staff",
) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, encodeSession(userId, sessionVersion, accountType), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE_SECONDS,
    path: "/",
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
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
