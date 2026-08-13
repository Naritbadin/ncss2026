export type ImportWorkflowStatus = "idle" | "preview" | "success" | "error";
export type ImportWorkflowStepState = "current" | "done" | "error" | "upcoming";

const labels = [
  "เลือกไฟล์",
  "ตรวจสอบ",
  "สรุปการเปลี่ยนแปลง",
  "ยืนยัน",
  "ผลลัพธ์",
] as const;

export function importWorkflowProgress(status: ImportWorkflowStatus) {
  const states: ImportWorkflowStepState[] = status === "success"
    ? ["done", "done", "done", "done", "done"]
    : status === "preview"
      ? ["done", "done", "done", "current", "upcoming"]
      : status === "error"
        ? ["done", "error", "upcoming", "upcoming", "upcoming"]
        : ["current", "upcoming", "upcoming", "upcoming", "upcoming"];

  return labels.map((label, index) => ({ label, state: states[index] }));
}

export function isCurrentImportPreview(
  status: ImportWorkflowStatus,
  previewSignature: string,
  currentSignature: string,
) {
  return status === "preview" && previewSignature === currentSignature;
}
