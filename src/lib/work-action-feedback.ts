const messages: Record<string, string> = {
  ATTACHMENT_TOO_MANY_FILES: "หนังสือหนึ่งฉบับมีไฟล์แนบรวมได้ไม่เกิน 10 ไฟล์ กรุณาลดจำนวนไฟล์ใหม่",
  ATTACHMENT_TOTAL_TOO_LARGE: "ไฟล์เดิมและไฟล์ใหม่รวมกันต้องไม่เกิน 50 MB กรุณาลดขนาดไฟล์",
  ATTACHMENT_TOO_LARGE: "ไฟล์แต่ละไฟล์ต้องไม่เกิน 10 MB กรุณาลดขนาดไฟล์",
  ATTACHMENT_UNSUPPORTED_TYPE: "ไฟล์ไม่ใช่เอกสารหรือรูปแบบที่รองรับ หรือโครงสร้างไฟล์เสีย กรุณาบันทึกไฟล์ใหม่ (Word ที่เข้ารหัสไม่รองรับ)",
  ATTACHMENT_MIME_MISMATCH: "ชนิดไฟล์ไม่ตรงกับเนื้อหา กรุณาเลือกไฟล์ต้นฉบับอีกครั้ง",
  ATTACHMENT_EXTENSION_MISMATCH: "นามสกุลไฟล์ไม่ตรงกับเนื้อหา กรุณาเลือกไฟล์ต้นฉบับอีกครั้ง",
  ATTACHMENT_STORAGE_LOW: "พื้นที่จัดเก็บเหลือน้อย ระบบพักรับไฟล์ใหม่ กรุณาติดต่อผู้ดูแล",
  ATTACHMENT_STORAGE_UNAVAILABLE: "ไม่สามารถตรวจพื้นที่เก็บไฟล์ได้ กรุณาติดต่อผู้ดูแลแล้วลองใหม่",
  ACTIVE_WORK_ASSIGNEE_REQUIRED: "ผู้รับผิดชอบบางคนไม่ได้ปฏิบัติงานหรืออยู่นอกช่วงฝึกสอน กรุณาตรวจรายชื่ออีกครั้ง",
  WORK_ASSIGNEE_REQUIRED: "กรุณาเลือกผู้รับผิดชอบอย่างน้อยหนึ่งคน",
  RECEIPT_YEAR_IMMUTABLE: "ไม่สามารถเปลี่ยนวันที่รับข้ามปีของเลขรับเดิมได้",
  INVALID_DOCUMENT_URGENCY: "กรุณาเลือกระดับความเร่งด่วนจากรายการ",
};
export async function workActionFeedback<T>(task: () => Promise<T>, success: string) {
  try { const result = await task(); return { ok: true as const, message: success, result }; }
  catch (error) {
    if (error && typeof error === "object" && "digest" in error && String(error.digest).startsWith("NEXT_REDIRECT")) throw error;
    return { ok: false as const, message: messages[error instanceof Error ? error.message : ""] ?? "บันทึกไม่สำเร็จ กรุณาตรวจข้อมูลแล้วลองใหม่ หากยังไม่ได้ให้ติดต่อผู้ดูแล" };
  }
}
