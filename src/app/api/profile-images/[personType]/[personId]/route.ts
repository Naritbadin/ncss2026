import { randomBytes } from "node:crypto";

import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { NextResponse } from "next/server";
import sharp from "sharp";

import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  detectSupportedImageSignature,
  PROFILE_IMAGE_MAX_BYTES,
  profileImageUploadAccess,
  type ProfileImagePersonType,
} from "@/lib/profile-image-policy";
import { deleteProfileImage, writeProfileImage } from "@/lib/profile-image-storage";
import { bangkokNow } from "@/lib/school-time";
import { assertUploadStorageCapacity } from "@/lib/storage-health";
import { traineePlacementState } from "@/lib/trainee-access";

type Params = { personId: string; personType: string };
type TargetRow = RowDataPacket & {
  target_exists: number;
  is_advisee: number;
  old_key: string | null;
};

async function queueImageCleanup(storageKey: string | null | undefined, actorId: number) {
  if (!storageKey) return;
  await db.execute(
    `INSERT IGNORE INTO upload_cleanup_jobs(storage_key,requested_by_user_id) VALUES(:storageKey,:actorId)`,
    { actorId, storageKey },
  );
}

async function deleteImageOrQueue(storageKey: string | null | undefined, actorId: number) {
  if (!storageKey) return;
  try {
    await deleteProfileImage(storageKey);
  } catch {
    await queueImageCleanup(storageKey, actorId);
  }
}

function error(message: string, status: number) {
  return NextResponse.json({ message, ok: false }, { status });
}

function parseTarget(params: Params) {
  const personType = params.personType === "students"
    ? "student"
    : params.personType === "staff" ? "staff" : null;
  const personId = Number(params.personId);
  return {
    personId,
    personType: personType as ProfileImagePersonType | null,
    valid: Boolean(personType) && Number.isSafeInteger(personId) && personId > 0,
  };
}

function targetDescriptor(personType: ProfileImagePersonType) {
  return personType === "student"
    ? { entityTable: "students", folder: "students", idColumn: "id", table: "students" }
    : { entityTable: "teachers", folder: "staff", idColumn: "user_id", table: "teachers" };
}

async function targetAccess(
  actor: Awaited<ReturnType<typeof getCurrentUser>>,
  personType: ProfileImagePersonType,
  personId: number,
) {
  if (!actor || actor.accountType !== "staff") return null;
  const activeEmployment = !actor.employmentStatus || actor.employmentStatus === "ปฏิบัติงาน";
  const activePlacement = actor.role !== "trainee" || traineePlacementState({
    endsOn: actor.trainingEndsOn,
    startsOn: actor.trainingStartsOn,
    today: bangkokNow().date,
  }) === "active";

  const [rows] = personType === "staff"
    ? await db.execute<TargetRow[]>(
        `SELECT 1 target_exists,t.profile_image_key old_key,FALSE is_advisee
         FROM teachers t
         INNER JOIN users u ON u.id=t.user_id AND u.deleted_at IS NULL
         WHERE u.id=:personId AND t.deleted_at IS NULL LIMIT 1`,
        { personId },
      )
    : await db.execute<TargetRow[]>(
        `SELECT 1 target_exists,s.profile_image_key old_key,
                EXISTS(
                  SELECT 1
                  FROM student_enrollments se
                  INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
                  INNER JOIN classroom_advisors ca ON ca.classroom_id=se.classroom_id
                  WHERE se.student_id=s.id AND se.status='กำลังศึกษา'
                    AND ca.teacher_user_id=:actorId
                ) is_advisee
         FROM students s
         WHERE s.id=:personId AND s.deleted_at IS NULL LIMIT 1`,
        { actorId: actor.id, personId },
      );
  const target = rows[0];
  if (!target || Number(target.target_exists) < 1) return null;
  return {
    actor,
    allowed: activeEmployment && activePlacement && profileImageUploadAccess({
      actorId: actor.id,
      isAdvisee: Boolean(target.is_advisee),
      personId,
      personType,
      role: actor.role,
    }),
    oldKey: target.old_key,
  };
}

export async function POST(request: Request, { params }: { params: Promise<Params> }) {
  const target = parseTarget(await params);
  if (!target.valid || !target.personType) return error("ไม่พบข้อมูลที่ต้องการอัปโหลดรูป", 404);

  const access = await targetAccess(await getCurrentUser(), target.personType, target.personId);
  if (!access) return error("ไม่พบข้อมูลที่ต้องการอัปโหลดรูป", 404);
  if (!access.allowed) return error("คุณไม่มีสิทธิ์เปลี่ยนรูปนี้", 403);

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > PROFILE_IMAGE_MAX_BYTES + 256_000) return error("ไฟล์รูปต้องมีขนาดไม่เกิน 5 MB", 413);

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("image");
  if (!(file instanceof File)) return error("กรุณาเลือกรูป JPG, PNG หรือ WebP", 400);
  if (file.size < 1 || file.size > PROFILE_IMAGE_MAX_BYTES) return error("ไฟล์รูปต้องมีขนาดไม่เกิน 5 MB", 413);

  const source = Buffer.from(await file.arrayBuffer());
  const detectedMime = detectSupportedImageSignature(source);
  if (!detectedMime) return error("รูปแบบไฟล์ไม่ถูกต้อง กรุณาใช้ JPG, PNG หรือ WebP", 415);
  if (file.type !== detectedMime) return error("ชนิดไฟล์ไม่ตรงกับข้อมูลรูป กรุณาเลือกรูปใหม่", 415);

  let output: Buffer;
  try {
    output = await sharp(source, { failOn: "error", limitInputPixels: 40_000_000 })
      .rotate()
      .resize(480, 480, { fit: "cover", position: "centre", withoutEnlargement: false })
      .webp({ effort: 5, quality: 84, smartSubsample: true })
      .toBuffer();
  } catch {
    return error("ไม่สามารถอ่านไฟล์รูปนี้ได้ กรุณาเลือกรูปอื่น", 415);
  }

  const descriptor = targetDescriptor(target.personType);
  const storageKey = `${descriptor.folder}/${target.personId}-${randomBytes(16).toString("hex")}.webp`;
  try {
    await assertUploadStorageCapacity(output.length);
    await writeProfileImage(storageKey, output);
  } catch (cause) {
    console.error("Profile image storage is unavailable", cause);
    return error("พื้นที่จัดเก็บรูปไม่พร้อมใช้งาน กรุณาลองใหม่ภายหลัง", 503);
  }

  let connection: PoolConnection | null = null;
  let previousKey = access.oldKey;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [lockedRows] = await connection.execute<(RowDataPacket & { old_key: string | null })[]>(
      `SELECT profile_image_key old_key FROM ${descriptor.table} WHERE ${descriptor.idColumn}=:personId FOR UPDATE`,
      { personId: target.personId },
    );
    previousKey = lockedRows[0]?.old_key ?? null;
    await connection.execute(
      `UPDATE ${descriptor.table}
       SET profile_image_key=:storageKey,
           profile_image_original_name=:originalName,
           profile_image_mime_type='image/webp',
           profile_image_bytes=:byteSize,
           profile_image_width=480,
           profile_image_height=480,
           profile_image_uploaded_at=NOW(),
           profile_image_uploaded_by_user_id=:actorId,
           profile_image_legacy_hidden=FALSE
       WHERE ${descriptor.idColumn}=:personId`,
      {
        actorId: access.actor.id,
        byteSize: output.length,
        originalName: file.name.slice(0, 255),
        personId: target.personId,
        storageKey,
      },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values,new_values)
       VALUES(:actorId,'update_profile_image',:entityTable,:personId,
              JSON_OBJECT('profile_image_key',:oldKey),
              JSON_OBJECT('profile_image_key',:storageKey,'bytes',:byteSize,'mime_type','image/webp'))`,
      {
        actorId: access.actor.id,
        byteSize: output.length,
        entityTable: descriptor.entityTable,
        oldKey: previousKey,
        personId: target.personId,
        storageKey,
      },
    );
    await connection.commit();
  } catch (cause) {
    await connection?.rollback();
    await deleteImageOrQueue(storageKey, access.actor.id);
    console.error("Profile image upload failed", cause);
    return error("บันทึกรูปไม่สำเร็จ กรุณาลองใหม่", 500);
  } finally {
    connection?.release();
  }

  await deleteImageOrQueue(previousKey, access.actor.id);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<Params> }) {
  const target = parseTarget(await params);
  if (!target.valid || !target.personType) return error("ไม่พบข้อมูลที่ต้องการลบรูป", 404);
  const access = await targetAccess(await getCurrentUser(), target.personType, target.personId);
  if (!access) return error("ไม่พบข้อมูลที่ต้องการลบรูป", 404);
  if (!access.allowed) return error("คุณไม่มีสิทธิ์ลบรูปนี้", 403);

  const descriptor = targetDescriptor(target.personType);
  const connection = await db.getConnection();
  let previousKey = access.oldKey;
  try {
    await connection.beginTransaction();
    const [lockedRows] = await connection.execute<(RowDataPacket & { old_key: string | null })[]>(
      `SELECT profile_image_key old_key FROM ${descriptor.table} WHERE ${descriptor.idColumn}=:personId FOR UPDATE`,
      { personId: target.personId },
    );
    previousKey = lockedRows[0]?.old_key ?? null;
    await connection.execute(
      `UPDATE ${descriptor.table}
       SET profile_image_key=NULL,profile_image_original_name=NULL,profile_image_mime_type=NULL,
           profile_image_bytes=NULL,profile_image_width=NULL,profile_image_height=NULL,
           profile_image_uploaded_at=NULL,profile_image_uploaded_by_user_id=NULL,
           profile_image_legacy_hidden=TRUE
       WHERE ${descriptor.idColumn}=:personId`,
      { personId: target.personId },
    );
    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,old_values)
       VALUES(:actorId,'delete_profile_image',:entityTable,:personId,JSON_OBJECT('profile_image_key',:oldKey))`,
      {
        actorId: access.actor.id,
        entityTable: descriptor.entityTable,
        oldKey: previousKey,
        personId: target.personId,
      },
    );
    await connection.commit();
  } catch (cause) {
    await connection.rollback();
    console.error("Profile image delete failed", cause);
    return error("ลบรูปไม่สำเร็จ กรุณาลองใหม่", 500);
  } finally {
    connection.release();
  }
  await deleteImageOrQueue(previousKey, access.actor.id);
  return NextResponse.json({ ok: true });
}
