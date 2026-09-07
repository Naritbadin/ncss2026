import { readFile } from "node:fs/promises";
import { extname, join, parse } from "node:path";

import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";

import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { safeProfileImageStorageKey } from "@/lib/profile-image-policy";
import { readProfileImage } from "@/lib/profile-image-storage";
import { bangkokNow } from "@/lib/school-time";
import { traineePlacementState } from "@/lib/trainee-access";

const allowedTypes = new Set(["staff", "students"]);
const allowedExtensions = ["webp", "jpg", "png"] as const;
const contentTypes: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  svg: "image/svg+xml",
  webp: "image/webp",
};

type Params = {
  filename: string;
  personType: string;
};

type ImageRow = RowDataPacket & { profile_image_key: string | null; profile_image_legacy_hidden: number };

export async function GET(
  _request: Request,
  { params }: { params: Promise<Params> },
) {
  const user = await getCurrentUser();

  if (!user) {
    return new NextResponse("Unauthorized", {
      headers: { "Cache-Control": "private, no-store" },
      status: 401,
    });
  }

  if (
    user.accountType === "staff"
    && (user.employmentStatus && user.employmentStatus !== "ปฏิบัติงาน"
      || user.role === "trainee" && traineePlacementState({
        startsOn: user.trainingStartsOn,
        endsOn: user.trainingEndsOn,
        today: bangkokNow().date,
      }) !== "active")
  ) {
    return new NextResponse("Unauthorized", {
      headers: { "Cache-Control": "private, no-store" },
      status: 401,
    });
  }

  const { filename, personType } = await params;

  if (!allowedTypes.has(personType)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const privateDir = join(process.cwd(), "assets", "profile-images");
  const parsed = parse(filename);
  const requestedExtension = extname(filename).replace(".", "").toLowerCase();
  const baseName = parsed.name.replace(/[^a-zA-Z0-9_-]/g, "");
  const baseNameCandidates = Array.from(new Set([baseName, baseName.toLowerCase()]));

  if (!baseName || !allowedExtensions.includes(requestedExtension as (typeof allowedExtensions)[number])) {
    return new NextResponse("Not found", { status: 404 });
  }

  if (
    user.accountType === "student" &&
    (personType !== "students" || baseName.toLowerCase() !== user.username.trim().toLowerCase())
  ) {
    return new NextResponse("Not found", { status: 404 });
  }

  const [uploadedRows] = personType === "students"
    ? await db.execute<ImageRow[]>(
        `SELECT profile_image_key,profile_image_legacy_hidden FROM students
         WHERE LOWER(student_code)=:code AND deleted_at IS NULL LIMIT 1`,
        { code: baseName.toLowerCase() },
      )
    : await db.execute<ImageRow[]>(
        `SELECT t.profile_image_key,t.profile_image_legacy_hidden
         FROM teachers t
         INNER JOIN users u ON u.id=t.user_id AND u.deleted_at IS NULL
         WHERE LOWER(COALESCE(t.employee_code,u.username))=:code AND t.deleted_at IS NULL LIMIT 1`,
        { code: baseName.toLowerCase() },
      );
  const uploadedKey = uploadedRows[0]?.profile_image_key;
  if (uploadedKey && safeProfileImageStorageKey(uploadedKey)) {
    try {
      const bytes = await readProfileImage(uploadedKey);
      return new NextResponse(bytes, {
        headers: {
          "Cache-Control": "private, no-cache",
          "Content-Type": "image/webp",
          "Vary": "Cookie",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch {
      // Keep legacy photos and the default avatar available if persistent storage is temporarily missing.
    }
  }

  const legacyPhotoRemoved = Boolean(uploadedRows[0]?.profile_image_legacy_hidden);

  for (const candidate of legacyPhotoRemoved ? [] : baseNameCandidates) {
    for (const extension of allowedExtensions) {
      try {
        const bytes = await readFile(join(privateDir, personType, `${candidate}.${extension}`));
        return new NextResponse(bytes, {
          headers: {
            "Cache-Control": "private, no-cache",
            "Content-Type": contentTypes[extension],
            "Vary": "Cookie",
            "X-Content-Type-Options": "nosniff",
          },
        });
      } catch {
        // Try the next supported filename/extension before falling back to the default profile image.
      }
    }
  }

  const fallback = await readFile(join(privateDir, "default-profile.svg"));
  return new NextResponse(fallback, {
    headers: {
      "Cache-Control": "private, no-cache",
      "Content-Type": contentTypes.svg,
      "Vary": "Cookie",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
