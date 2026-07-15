import { readFile } from "node:fs/promises";
import { extname, join, parse } from "node:path";

import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";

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

  for (const candidate of baseNameCandidates) {
    for (const extension of allowedExtensions) {
      try {
        const bytes = await readFile(join(privateDir, personType, `${candidate}.${extension}`));
        return new NextResponse(bytes, {
          headers: {
            "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400",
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
      "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400",
      "Content-Type": contentTypes.svg,
      "Vary": "Cookie",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
