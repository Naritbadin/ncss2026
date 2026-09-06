import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";

import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { readIncomingDocumentAttachment } from "@/lib/incoming-document-attachment-storage";
import { normalizeAttachmentFilename } from "@/lib/incoming-document-attachments";
import { bangkokNow } from "@/lib/school-time";
import { traineePlacementState } from "@/lib/trainee-access";
import { documentReadScope } from "@/lib/work-access-sql";

type Params = { attachmentId: string };
type AttachmentRow = RowDataPacket & {
  id: number;
  mime_type: string;
  original_filename: string;
  size_bytes: number;
  storage_key: string;
};

const contentTypes = new Set([
  "application/msword",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function response(message: string, status: number) {
  return new NextResponse(message, { headers: { "Cache-Control": "private, no-store" }, status });
}

export async function GET(_request: Request, { params }: { params: Promise<Params> }) {
  const user = await getCurrentUser();
  if (!user || user.accountType !== "staff") return response("Unauthorized", 401);
  if (user.employmentStatus && user.employmentStatus !== "ปฏิบัติงาน") return response("Forbidden", 403);
  if (user.role === "trainee" && traineePlacementState({
    endsOn: user.trainingEndsOn,
    startsOn: user.trainingStartsOn,
    today: bangkokNow().date,
  }) !== "active") return response("Forbidden", 403);
  const id = Number((await params).attachmentId);
  if (!Number.isSafeInteger(id) || id <= 0) return response("Not found", 404);

  const [rows] = await db.execute<AttachmentRow[]>(
    `SELECT a.id,a.storage_key,a.original_filename,a.mime_type,a.size_bytes
     FROM incoming_document_attachments a
     INNER JOIN incoming_documents d ON d.id=a.incoming_document_id
     WHERE a.id=:id
       AND ${documentReadScope(user.role)}
     LIMIT 1`,
    { actorId: user.id, id },
  );
  const attachment = rows[0];
  if (!attachment || !contentTypes.has(attachment.mime_type)) return response("Not found", 404);

  try {
    const bytes = await readIncomingDocumentAttachment(attachment.storage_key);
    const filename = normalizeAttachmentFilename(attachment.original_filename);
    return new NextResponse(bytes, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": `attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Content-Length": String(bytes.length),
        "Content-Type": attachment.mime_type,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return response("File not found", 404);
  }
}
