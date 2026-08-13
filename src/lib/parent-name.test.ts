import assert from "node:assert/strict";
import test from "node:test";

import { formatParentFullname, parseParentFullname } from "./parent-name.ts";

test("formats a separately stored parent prefix exactly once", () => {
  assert.equal(
    formatParentFullname({ prefix: "นาย", firstname: "สมชาย", lastname: "ใจดี" }),
    "นาย สมชาย ใจดี",
  );
});

test("removes prefixes accumulated by repeated profile saves", () => {
  assert.deepEqual(parseParentFullname("นาย นาย นาย สมชาย ใจดี", "นาย"), {
    prefix: "นาย",
    firstname: "สมชาย",
    lastname: "ใจดี",
  });
});

test("matches the longest common Thai prefix first", () => {
  assert.deepEqual(parseParentFullname("นางสาว นางสาว สมหญิง ใจดี", null), {
    prefix: "นางสาว",
    firstname: "สมหญิง",
    lastname: "ใจดี",
  });
});

test("preserves a name that has no title", () => {
  assert.deepEqual(parseParentFullname("สมใจ ใจดี", null), {
    prefix: null,
    firstname: "สมใจ",
    lastname: "ใจดี",
  });
});

test("uses and removes a custom stored prefix", () => {
  assert.deepEqual(parseParentFullname("ว่าที่ร้อยตรี ว่าที่ร้อยตรี สมศักดิ์ ใจดี", "ว่าที่ร้อยตรี"), {
    prefix: "ว่าที่ร้อยตรี",
    firstname: "สมศักดิ์",
    lastname: "ใจดี",
  });
});
