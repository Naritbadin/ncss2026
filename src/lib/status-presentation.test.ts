import assert from "node:assert/strict";
import test from "node:test";

import { statusPresentation } from "./status-presentation.ts";

test("staff attendance statuses use distinct semantic presentations", () => {
  assert.deepEqual(statusPresentation("มาปฏิบัติงาน"), { icon: "success", tone: "success" });
  assert.deepEqual(statusPresentation("สาย"), { icon: "clock", tone: "warning" });
  assert.deepEqual(statusPresentation("ลาป่วย"), { icon: "calendar", tone: "leave" });
  assert.deepEqual(statusPresentation("ไปราชการ"), { icon: "briefcase", tone: "official" });
  assert.deepEqual(statusPresentation("ขาด"), { icon: "alert", tone: "danger" });
  assert.deepEqual(statusPresentation("ยังไม่ลงเวลา"), { icon: "pending", tone: "muted" });
});

test("student and workflow statuses retain text-independent semantic meaning", () => {
  assert.deepEqual(statusPresentation("กิจกรรม"), { icon: "briefcase", tone: "official" });
  assert.deepEqual(statusPresentation("ขออนุญาตเข้าสาย"), { icon: "clock", tone: "info" });
  assert.deepEqual(statusPresentation("รอตรวจสอบ"), { icon: "pending", tone: "review" });
  assert.deepEqual(statusPresentation("ตรวจสอบแล้ว"), { icon: "success", tone: "success" });
  assert.deepEqual(statusPresentation("สถานะใหม่ที่ยังไม่รู้จัก"), { icon: "help", tone: "muted" });
});
