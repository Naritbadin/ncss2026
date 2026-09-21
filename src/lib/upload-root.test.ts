import assert from "node:assert/strict";
import test from "node:test";

import { defaultUploadRoot, LOCAL_UPLOAD_ROOT, VPS_UPLOAD_ROOT } from "./upload-root.ts";

test("uses workspace storage for Windows production-mode development", () => {
  assert.equal(defaultUploadRoot("production", "win32"), LOCAL_UPLOAD_ROOT);
});

test("uses shared VPS storage for Linux production", () => {
  assert.equal(defaultUploadRoot("production", "linux"), VPS_UPLOAD_ROOT);
});

test("uses workspace storage outside production", () => {
  assert.equal(defaultUploadRoot("development", "linux"), LOCAL_UPLOAD_ROOT);
  assert.equal(defaultUploadRoot("test", "win32"), LOCAL_UPLOAD_ROOT);
});
