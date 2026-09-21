"use client";

import { useState } from "react";
import { FileText } from "lucide-react";

import { Input } from "@/components/ui/input";

type SelectedFile = { name: string; size: number };

function fileSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function IncomingDocumentAttachmentPicker() {
  const [files, setFiles] = useState<SelectedFile[]>([]);

  return (
    <div className="space-y-3">
      <Input
        accept=".pdf,.doc,.docx,.jpeg,image/jpeg,image/png,image/webp"
        id="incoming-document-attachments"
        multiple
        name="attachments"
        onChange={(event) => setFiles(Array.from(event.target.files ?? [], ({ name, size }) => ({ name, size })))}
        type="file"
      />
      <div aria-live="polite" className="text-xs font-normal text-muted-foreground">
        {files.length
          ? `เลือก ${files.length} ไฟล์ · รวม ${fileSize(files.reduce((sum, file) => sum + file.size, 0))} · ระบบจะตรวจสอบไฟล์เมื่อบันทึก`
          : "ยังไม่ได้เลือกไฟล์ใหม่"}
      </div>
      {files.length ? (
        <ul className="space-y-1 rounded-lg border bg-muted/30 p-3 text-sm">
          {files.map((file, index) => (
            <li className="flex min-w-0 items-start gap-2" key={`${file.name}-${index}`}>
              <FileText aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
              <span className="min-w-0 flex-1 break-all">{file.name}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{fileSize(file.size)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
