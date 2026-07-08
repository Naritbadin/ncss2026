import { readFile } from "node:fs/promises";
import { extname, join, parse } from "node:path";

import { NextResponse } from "next/server";

const allowedTypes = new Set(["staff", "students"]);
const allowedExtensions = ["jpg", "png", "webp"] as const;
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
  const { filename, personType } = await params;

  if (!allowedTypes.has(personType)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const publicDir = join(process.cwd(), "public", "profile-images");
  const parsed = parse(filename);
  const requestedExtension = extname(filename).replace(".", "").toLowerCase();
  const baseName = parsed.name.replace(/[^a-zA-Z0-9_-]/g, "");
  const baseNameCandidates = Array.from(new Set([baseName, baseName.toLowerCase()]));

  if (!baseName || !allowedExtensions.includes(requestedExtension as (typeof allowedExtensions)[number])) {
    return new NextResponse("Not found", { status: 404 });
  }

  for (const candidate of baseNameCandidates) {
    for (const extension of allowedExtensions) {
      try {
        const bytes = await readFile(join(publicDir, personType, `${candidate}.${extension}`));
        return new NextResponse(bytes, {
          headers: {
            "Cache-Control": "public, max-age=60",
            "Content-Type": contentTypes[extension],
          },
        });
      } catch {
        // Try the next supported filename/extension before falling back to the default profile image.
      }
    }
  }

  const fallback = await readFile(join(publicDir, "default-profile.svg"));
  return new NextResponse(fallback, {
    headers: {
      "Cache-Control": "public, max-age=60",
      "Content-Type": contentTypes.svg,
    },
  });
}
