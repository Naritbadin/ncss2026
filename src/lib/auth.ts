import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { RowDataPacket } from "mysql2";

import { db } from "@/lib/db";

const SESSION_COOKIE = "ncss_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;

export type CurrentUser = {
  id: number;
  username: string;
  prefix: string | null;
  firstname: string;
  lastname: string;
  role: "admin" | "teacher" | "executive";
};

type UserRow = RowDataPacket & CurrentUser & {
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

function encodeSession(userId: number, sessionVersion: number) {
  const payload = Buffer.from(
    JSON.stringify({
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
      Date.now() - decoded.issuedAt > SESSION_MAX_AGE_SECONDS * 1000
    ) {
      return null;
    }

    return {
      userId: decoded.userId as number,
      sessionVersion: decoded.sessionVersion as number,
    };
  } catch {
    return null;
  }
}

const getUserById = cache(async (userId: number) => {
  const [rows] = await db.execute<UserRow[]>(
    `SELECT id, username, prefix, firstname, lastname, role, session_version
     FROM users
     WHERE id = :userId
      AND deleted_at IS NULL
     LIMIT 1`,
    { userId },
  );

  return rows[0] ?? null;
});

const getTeacherEmploymentStatus = cache(async (userId: number) => {
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT employment_status
     FROM teachers
     WHERE user_id=:userId
     LIMIT 1`,
    { userId },
  );

  return rows[0]?.employment_status ? String(rows[0].employment_status) : null;
});

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const session = decodeSession(cookieStore.get(SESSION_COOKIE)?.value);

  if (!session) {
    return null;
  }

  const user = await getUserById(session.userId);

  if (!user || user.session_version !== session.sessionVersion) {
    return null;
  }

  return {
    id: user.id,
    username: user.username,
    prefix: user.prefix,
    firstname: user.firstname,
    lastname: user.lastname,
    role: user.role,
  };
}

export async function setSession(userId: number, sessionVersion: number) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, encodeSession(userId, sessionVersion), {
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

export async function requireRole(roles: CurrentUser["role"][]) {
  const user = await requireUser();

  if (!roles.includes(user.role)) {
    redirect(user.role === "executive" ? "/reports/attendance" : "/teacher");
  }

  if (user.role === "teacher") {
    const employmentStatus = await getTeacherEmploymentStatus(user.id);
    if (employmentStatus && employmentStatus !== "ปฏิบัติงาน") {
      redirect("/inactive");
    }
  }

  return user;
}
