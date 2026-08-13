export function importErrorMessage(error: unknown) {
  const rawMessage = error instanceof Error ? error.message : "เกิดข้อผิดพลาดระหว่างนำเข้า";
  const invalidRow = rawMessage.match(/^INVALID_CSV_ROW_(\d+)$/);
  if (invalidRow) {
    return `แถวที่ ${invalidRow[1]}: จำนวนคอลัมน์มากกว่าหัวตาราง กรุณาตรวจเครื่องหมายคอมมาและหัวคอลัมน์`;
  }
  if (rawMessage === "DUPLICATE_CSV_HEADER") {
    return "หัวคอลัมน์ซ้ำกัน กรุณาแก้ชื่อคอลัมน์ให้ไม่ซ้ำแล้วตรวจสอบใหม่";
  }
  if (rawMessage === "INVALID_CSV_HEADER") {
    return "หัวตารางไม่ครบ กรุณาตรวจชื่อคอลัมน์และช่องว่างในแถวแรก";
  }
  if (rawMessage === "INVALID_CSV_QUOTES") {
    return "เครื่องหมายคำพูดใน CSV ไม่ครบคู่ กรุณาตรวจข้อมูลแล้วลองใหม่";
  }
  return rawMessage;
}
