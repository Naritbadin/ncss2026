import assert from "node:assert/strict";
import test from "node:test";

import { importWorkflowProgress, isCurrentImportPreview } from "./import-workflow-progress.ts";

test("import workflow opens at file selection and moves confirmation after a valid preview", () => {
  assert.deepEqual(importWorkflowProgress("idle").map((step) => step.state), [
    "current", "upcoming", "upcoming", "upcoming", "upcoming",
  ]);
  assert.deepEqual(importWorkflowProgress("preview").map((step) => step.state), [
    "done", "done", "done", "current", "upcoming",
  ]);
});

test("import workflow identifies validation errors and completes with a result", () => {
  assert.deepEqual(importWorkflowProgress("error").map((step) => step.state), [
    "done", "error", "upcoming", "upcoming", "upcoming",
  ]);
  assert.deepEqual(importWorkflowProgress("success").map((step) => step.state), [
    "done", "done", "done", "done", "done",
  ]);
});

test("preview becomes stale as soon as the selected data or reason changes", () => {
  assert.equal(isCurrentImportPreview("preview", "file-a\0reason-a", "file-a\0reason-a"), true);
  assert.equal(isCurrentImportPreview("preview", "file-a\0reason-a", "file-b\0reason-a"), false);
  assert.equal(isCurrentImportPreview("success", "file-a\0reason-a", "file-a\0reason-a"), false);
});
