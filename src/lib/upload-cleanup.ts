import type { RowDataPacket } from "mysql2";
import { db } from "@/lib/db";
import { deleteIncomingDocumentAttachment } from "@/lib/incoming-document-attachment-storage";
import { deleteProfileImage } from "@/lib/profile-image-storage";

export async function processUploadCleanup(keys?: readonly string[]) {
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT id,storage_key FROM upload_cleanup_jobs ${keys?.length ? `WHERE storage_key IN (${keys.map(() => "?").join(",")})` : ""} ORDER BY id LIMIT 100`,
    keys?.length ? [...keys] : [],
  );
  let failed = 0;
  for (const row of rows) {
    try {
      const storageKey = String(row.storage_key);
      if (storageKey.startsWith("students/") || storageKey.startsWith("staff/")) await deleteProfileImage(storageKey);
      else await deleteIncomingDocumentAttachment(storageKey);
      await db.execute(`DELETE FROM upload_cleanup_jobs WHERE id=?`, [row.id]);
    } catch (error) {
      failed++;
      const code = error && typeof error === "object" && "code" in error ? String(error.code).slice(0, 80) : "CLEANUP_FAILED";
      await db.execute(`UPDATE upload_cleanup_jobs SET attempts=attempts+1,last_error_code=? WHERE id=?`, [code, row.id]);
    }
  }
  return { processed: rows.length - failed, failed };
}

export async function pendingUploadCleanupCount() {
  const [rows] = await db.query<RowDataPacket[]>(`SELECT COUNT(*) count FROM upload_cleanup_jobs`);
  return Number(rows[0].count);
}
