import assert from "node:assert/strict";
import test from "node:test";

import { importErrorMessage } from "./import-error-message.ts";

test("CSV parser failures point to the row and explain how to recover", () => {
  assert.equal(
    importErrorMessage(new Error("INVALID_CSV_ROW_12")),
    "แถวที่ 12: จำนวนคอลัมน์มากกว่าหัวตาราง กรุณาตรวจเครื่องหมายคอมมาและหัวคอลัมน์",
  );
  assert.equal(
    importErrorMessage(new Error("DUPLICATE_CSV_HEADER")),
    "หัวคอลัมน์ซ้ำกัน กรุณาแก้ชื่อคอลัมน์ให้ไม่ซ้ำแล้วตรวจสอบใหม่",
  );
});
