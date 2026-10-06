"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

import { db } from "@/lib/db";
import { clearSession, requireRole, requireUser, setSession } from "@/lib/auth";
import {
  clearLoginFailures,
  isLoginBlocked,
  loginIdentifier,
  recordLoginFailure,
} from "@/lib/login-rate-limit";
import { hashPassword, verifyPassword } from "@/lib/password";
import { staffHomePathForRole, type StaffRole } from "@/lib/staff-home";
import { studentPortalReadiness } from "@/lib/student-portal-access";

type LoginUserRow = RowDataPacket & {
  id: number;
  username: string;
  password_hash: string;
  session_version: number;
  role: StaffRole;
};

type LoginStudentRow = RowDataPacket & {
  account_id: number | null;
  student_id: number;
  username: string;
  birth_date: string | null;
  current_status_code: string | null;
  has_active_enrollment: number;
  legacy_status: string | null;
  locked_at: string | null;
  session_version: number | null;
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

async function ensureStudentAccount(student: LoginStudentRow) {
  const accountUsername = student.username.trim();

  if (student.account_id) {
    await db.execute(
      `UPDATE student_accounts
       SET username = :username,
           last_login_at = NOW()
       WHERE id = :accountId`,
      { accountId: student.account_id, username: accountUsername },
    );
    return { accountId: student.account_id, sessionVersion: Number(student.session_version ?? 0) };
  }

  const [result] = await db.execute<ResultSetHeader>(
    `INSERT INTO student_accounts
      (student_id, username, password_hash, force_password_change, last_login_at)
     VALUES
      (:studentId, :username, :passwordHash, FALSE, NOW())`,
    {
      passwordHash: hashPassword(randomLoginPlaceholder()),
      studentId: student.student_id,
      username: accountUsername,
    },
  );

  return { accountId: result.insertId, sessionVersion: 0 };
}

function randomLoginPlaceholder() {
  return `birthdate-login-disabled-${randomUUID()}`;
}

export async function loginAction(formData: FormData) {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const remember = formData.get("remember") === "yes";
  const normalizedPassword = normalizeStudentPasswordInput(password);

  if (!username || username.length > 50 || !password || password.length > 256) {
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

  if (user && verifyPassword(password, user.password_hash)) {
    await clearLoginFailures(identifierHash);
    await setSession(user.id, user.session_version, "staff", remember);
    redirect(staffHomePathForRole(user.role));
  }

  let studentRows: LoginStudentRow[];

  try {
    [studentRows] = await db.execute<LoginStudentRow[]>(
      `SELECT
          sa.id account_id,
          s.id student_id,
          TRIM(s.student_code) username,
          DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,
          DATE_FORMAT(sa.locked_at,'%Y-%m-%d %H:%i:%s') locked_at,
          sa.session_version,
          s.current_status_code,
          s.status legacy_status,
          EXISTS(
            SELECT 1
            FROM student_enrollments se
            INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
            WHERE se.student_id=s.id AND se.status='กำลังศึกษา'
          ) has_active_enrollment
       FROM students s
       LEFT JOIN student_accounts sa
        ON sa.student_id = s.id
       WHERE TRIM(s.student_code) = :username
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
  const studentReadiness = student
    ? studentPortalReadiness({
        currentStatusCode: student.current_status_code,
        hasActiveEnrollment: Boolean(student.has_active_enrollment),
        legacyStatus: student.legacy_status,
        lockedAt: student.locked_at,
      })
    : null;

  if (student && studentBirthDatePassword(student.birth_date) === normalizedPassword) {
    if (studentReadiness === "not-enrolled") redirect("/login?error=not-enrolled");
    if (studentReadiness !== "ready") redirect("/login?error=invalid");
    await clearLoginFailures(identifierHash);
    const account = await ensureStudentAccount(student);
    await setSession(account.accountId, account.sessionVersion, "student", remember);
    redirect("/student");
  }

  await recordLoginFailure(identifierHash);
  redirect("/login?error=invalid");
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

export async function resetStaffPasswordAction(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const staffId = Number(formData.get("staffId"));
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmation = String(formData.get("confirmPassword") ?? "");

  if (!Number.isSafeInteger(staffId) || staffId <= 0 || !validNewPassword(newPassword, confirmation)) {
    return { ok: false, message: "กรุณาเลือกบุคลากรและกำหนดรหัสผ่าน 8-128 ตัวอักษรให้ตรงกัน" };
  }

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      `UPDATE users
       SET password_hash = :passwordHash,
           session_version = session_version + 1
       WHERE id = :staffId
         AND role IN ('admin','teacher','executive','trainee')
         AND deleted_at IS NULL`,
      { passwordHash: hashPassword(newPassword), staffId },
    );

    if (!("affectedRows" in result) || result.affectedRows !== 1) {
      await connection.rollback();
      return { ok: false, message: "ไม่พบบัญชีบุคลากรที่เลือก" };
    }

    await connection.execute(
      `INSERT INTO audit_logs
        (actor_user_id, action, entity_table, entity_id, reason)
       VALUES (:adminId, 'password_reset', 'users', :staffId, 'admin reset')`,
      { adminId: admin.id, staffId },
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  return { ok: true, message: "รีเซ็ตรหัสผ่านบุคลากรเรียบร้อยแล้ว" };
}

export async function logoutAction() {
  await clearSession();
  redirect("/login");
}
