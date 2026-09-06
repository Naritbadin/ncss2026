import assert from "node:assert/strict";
import test from "node:test";

import {
  evaluateUploadStorage,
  UPLOAD_STORAGE_MIN_FREE_BYTES,
  uploadStorageCanAccept,
} from "./storage-health.ts";

test("upload storage is ready when the safety margin is available", () => {
  const health = evaluateUploadStorage({
    freeBytes: UPLOAD_STORAGE_MIN_FREE_BYTES + 1,
    totalBytes: 100 * 1024 * 1024 * 1024,
  });
  assert.equal(health.status, "ready");
  assert.equal(health.ok, true);
});

test("upload storage becomes unavailable for new files below the safety margin", () => {
  const health = evaluateUploadStorage({
    freeBytes: UPLOAD_STORAGE_MIN_FREE_BYTES - 1,
    totalBytes: 100 * 1024 * 1024 * 1024,
  });
  assert.equal(health.status, "low_space");
  assert.equal(health.ok, false);
});

test("invalid filesystem statistics are reported as unavailable", () => {
  const health = evaluateUploadStorage({ freeBytes: null, totalBytes: null });
  assert.equal(health.status, "unavailable");
  assert.equal(health.ok, false);
  assert.equal(health.freeBytes, null);
});

test("capacity checks keep the safety margin after the pending upload", () => {
  const health = evaluateUploadStorage({
    freeBytes: UPLOAD_STORAGE_MIN_FREE_BYTES + 100,
    totalBytes: 100 * 1024 * 1024 * 1024,
  });
  assert.equal(uploadStorageCanAccept(health, 100), true);
  assert.equal(uploadStorageCanAccept(health, 101), false);
});
