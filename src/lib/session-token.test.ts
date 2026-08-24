import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";

import {
  createSessionToken,
  readSessionToken,
  REMEMBERED_SESSION_MAX_AGE_SECONDS,
  SHORT_SESSION_MAX_AGE_SECONDS,
} from "./session-token.ts";

const secret = "test-secret-that-is-long-enough-for-session-signing";
const issuedAt = Date.UTC(2026, 7, 24, 8, 0, 0);

test("remembered sessions remain valid for 30 days", () => {
  const session = createSessionToken({
    accountType: "staff",
    issuedAt,
    remember: true,
    secret,
    sessionVersion: 3,
    userId: 42,
  });

  assert.equal(session.maxAgeSeconds, REMEMBERED_SESSION_MAX_AGE_SECONDS);
  assert.deepEqual(
    readSessionToken(session.value, secret, issuedAt + (29 * 24 * 60 * 60 * 1000)),
    { accountType: "staff", remember: true, sessionVersion: 3, userId: 42 },
  );
  assert.equal(
    readSessionToken(session.value, secret, issuedAt + (30 * 24 * 60 * 60 * 1000)),
    null,
  );
});

test("sessions on a shared device expire after 8 hours", () => {
  const session = createSessionToken({
    accountType: "student",
    issuedAt,
    remember: false,
    secret,
    sessionVersion: 1,
    userId: 99,
  });

  assert.equal(session.maxAgeSeconds, SHORT_SESSION_MAX_AGE_SECONDS);
  assert.deepEqual(
    readSessionToken(session.value, secret, issuedAt + (7 * 60 * 60 * 1000)),
    { accountType: "student", remember: false, sessionVersion: 1, userId: 99 },
  );
  assert.equal(readSessionToken(session.value, secret, issuedAt + (8 * 60 * 60 * 1000)), null);
});

test("a modified session token is rejected", () => {
  const session = createSessionToken({
    accountType: "staff",
    issuedAt,
    remember: true,
    secret,
    sessionVersion: 0,
    userId: 1,
  });

  assert.equal(readSessionToken(`${session.value}changed`, secret, issuedAt), null);
});

test("existing session tokens keep their original 8-hour lifetime", () => {
  const payload = Buffer.from(JSON.stringify({
    accountType: "staff",
    issuedAt,
    sessionVersion: 2,
    userId: 7,
  })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("hex");
  const legacyToken = `${payload}.${signature}`;

  assert.deepEqual(
    readSessionToken(legacyToken, secret, issuedAt + (7 * 60 * 60 * 1000)),
    { accountType: "staff", remember: false, sessionVersion: 2, userId: 7 },
  );
  assert.equal(readSessionToken(legacyToken, secret, issuedAt + (8 * 60 * 60 * 1000)), null);
});
