"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { RowDataPacket } from "mysql2";

import { db } from "@/lib/db";
import { clearSession, requireRole, requireUser, setSession } from "@/lib/auth";
import {
  clearLoginFailures,
  isLoginBlocked,
  loginIdentifier,
  recordLoginFailure,
} from "@/lib/login-rate-limit";
import { hashPassword, verifyPassword } from "@/lib/password";

type LoginUserRow = RowDataPacket & {
  id: number;
  username: string;
  password_hash: string;
  session_version: number;
  role: "admin" | "teacher" | "executive";
};

type LoginStudentRow = RowDataPacket & {
  id: number;
  username: string;
  birth_date: string | null;
  session_version: number;
};

type PasswordUserRow = RowDataPacket & {
  id: number;
  password_hash: string;
  session_version: number;
};

function clientIp(headerStore: Awaited<ReturnType<typeof headers>>) {
  return (
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headerStore.get("x-real-ip") ||
    "unknown"
  );
}

function validNewPassword(password: string, confirmation: string) {
  return password.length >= 8 && password.length <= 128 && password === confirmation;
}

function normalizeStudentPasswordInput(value: string) {
  const thaiDigits = "๐๑๒๓๔๕๖๗๘๙";
  const normalizedDigits = value
    .trim()
    .replace(/[๐-๙]/g, (digit) => String(thaiDigits.indexOf(digit)))
    .replace(/[-.]/g, "/");
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(normalizedDigits);
  if (!match) return normalizedDigits;

  return [
    match[1].padStart(2, "0"),
    match[2].padStart(2, "0"),
    match[3],
  ].join("/");
}

function studentBirthDatePassword(value: string | null) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!match) return null;

  const storedYear = Number(match[1]);
  const buddhistYear = storedYear >= 2400 ? storedYear : storedYear + 543;
  return `${match[3]}/${match[2]}/${buddhistYear}`;
}

export async function loginAction(formData: FormData) {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const normalizedPassword = normalizeStudentPasswordInput(password);

  if (!username || !password) {
    redirect("/login?error=missing");
  }

  const headerStore = await headers();
  const identifierHash = loginIdentifier(username, clientIp(headerStore));

  let rows: LoginUserRow[];

  try {
    if (await isLoginBlocked(identifierHash)) {
      redirect("/login?error=limited");
    }

    [rows] = await db.execute<LoginUserRow[]>(
      `SELECT id, username, password_hash, session_version, role
       FROM users
       WHERE username = :username
        AND deleted_at IS NULL
       LIMIT 1`,
      { username },
    );
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) {
      throw error;
    }
    redirect("/login?error=unavailable");
  }
  const user = rows[0];

  if (user) {
    if (!verifyPassword(password, user.password_hash)) {
      await recordLoginFailure(identifierHash);
      redirect("/login?error=invalid");
    }

    await clearLoginFailures(identifierHash);
    await setSession(user.id, user.session_version);
    redirect(user.role === "executive" ? "/executive" : "/teacher");
  }

  let studentRows: LoginStudentRow[];

  try {
    [studentRows] = await db.execute<LoginStudentRow[]>(
      `SELECT sa.id, sa.username, DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date, sa.session_version
       FROM student_accounts sa
       INNER JOIN students s ON s.id = sa.student_id
       WHERE sa.username = :username
        AND sa.locked_at IS NULL
        AND s.deleted_at IS NULL
       LIMIT 1`,
      { username },
    );
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) {
      throw error;
    }
    redirect("/login?error=unavailable");
  }

  const student = studentRows[0];

  if (!student || studentBirthDatePassword(student.birth_date) !== normalizedPassword) {
    await recordLoginFailure(identifierHash);
    redirect("/login?error=invalid");
  }

  await clearLoginFailures(identifierHash);
  await db.execute(
    `UPDATE student_accounts SET last_login_at = NOW() WHERE id = :accountId`,
    { accountId: student.id },
  );
  await setSession(student.id, student.session_version, "student");
  redirect("/student");
}

export async function changePasswordAction(formData: FormData) {
  const user = await requireUser();

  if (user.accountType === "student") {
    redirect("/student");
  }

  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmation = String(formData.get("confirmPassword") ?? "");

  if (!validNewPassword(newPassword, confirmation)) {
    redirect("/account/password?error=invalid");
  }

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<PasswordUserRow[]>(
      `SELECT id, password_hash, session_version
       FROM users
       WHERE id = :userId AND deleted_at IS NULL
       FOR UPDATE`,
      { userId: user.id },
    );
    const account = rows[0];

    if (!account || !verifyPassword(currentPassword, account.password_hash)) {
      redirect("/account/password?error=current");
    }

    if (verifyPassword(newPassword, account.password_hash)) {
      redirect("/account/password?error=same");
    }

    const nextSessionVersion = account.session_version + 1;
    await connection.execute(
      `UPDATE users
       SET password_hash = :passwordHash,
           session_version = :sessionVersion
       WHERE id = :userId`,
      {
        passwordHash: hashPassword(newPassword),
        sessionVersion: nextSessionVersion,
        userId: user.id,
      },
    );
    await connection.execute(
      `INSERT INTO audit_logs
        (actor_user_id, action, entity_table, entity_id, reason)
       VALUES (:userId, 'password_changed', 'users', :userId, 'self-service')`,
      { userId: user.id },
    );
    await connection.commit();
    await setSession(user.id, nextSessionVersion);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  redirect("/account/password?success=changed");
}

export async function resetTeacherPasswordAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const teacherId = Number(formData.get("teacherId"));
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmation = String(formData.get("confirmPassword") ?? "");

  if (!Number.isInteger(teacherId) || !validNewPassword(newPassword, confirmation)) {
    redirect("/admin/passwords?error=invalid");
  }

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      `UPDATE users
       SET password_hash = :passwordHash,
           session_version = session_version + 1
       WHERE id = :teacherId
        AND role = 'teacher'
        AND deleted_at IS NULL`,
      { passwordHash: hashPassword(newPassword), teacherId },
    );

    if (!("affectedRows" in result) || result.affectedRows !== 1) {
      redirect("/admin/passwords?error=teacher");
    }

    await connection.execute(
      `INSERT INTO audit_logs
        (actor_user_id, action, entity_table, entity_id, reason)
       VALUES (:adminId, 'password_reset', 'users', :teacherId, 'admin reset')`,
      { adminId: admin.id, teacherId },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  redirect("/admin/passwords?success=reset");
}

export async function logoutAction() {
  await clearSession();
  redirect("/login");
}
