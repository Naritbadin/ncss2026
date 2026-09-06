import assert from "node:assert/strict";
import test from "node:test";

import {
  detectSupportedImageSignature,
  profileImageUploadAccess,
  safeProfileImageStorageKey,
} from "./profile-image-policy.ts";

test("recognizes supported image bytes instead of trusting the filename", () => {
  assert.equal(detectSupportedImageSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(detectSupportedImageSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
  assert.equal(detectSupportedImageSignature(Buffer.from("RIFF1234WEBP")), "image/webp");
  assert.equal(detectSupportedImageSignature(Buffer.from("not an image")), null);
});

test("accepts only generated webp storage keys", () => {
  assert.equal(safeProfileImageStorageKey("students/42-0123456789abcdef0123456789abcdef.webp"), true);
  assert.equal(safeProfileImageStorageKey("../students/42.webp"), false);
  assert.equal(safeProfileImageStorageKey("students/42.jpg"), false);
});

test("grants photo editing to admins, owners, and active classroom advisors only", () => {
  assert.equal(profileImageUploadAccess({ actorId: 1, isAdvisee: false, personId: 99, personType: "student", role: "admin" }), true);
  assert.equal(profileImageUploadAccess({ actorId: 7, isAdvisee: false, personId: 7, personType: "staff", role: "teacher" }), true);
  assert.equal(profileImageUploadAccess({ actorId: 8, isAdvisee: true, personId: 42, personType: "student", role: "trainee" }), true);
  assert.equal(profileImageUploadAccess({ actorId: 8, isAdvisee: false, personId: 42, personType: "student", role: "trainee" }), false);
  assert.equal(profileImageUploadAccess({ actorId: 5, isAdvisee: true, personId: 42, personType: "student", role: "executive" }), false);
  assert.equal(profileImageUploadAccess({ actorId: 42, isAdvisee: false, personId: 42, personType: "staff", role: "executive" }), false);
});
