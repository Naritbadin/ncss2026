import assert from "node:assert/strict";
import test from "node:test";

import { loginIdentifier } from "./login-identifier.ts";

test("normalizes username case but keeps client IP in the login bucket", () => {
  const previousSecret = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = "rate-limit-test-secret";

  try {
    assert.equal(loginIdentifier("Teacher01", "127.0.0.1"), loginIdentifier("teacher01", "127.0.0.1"));
    assert.notEqual(loginIdentifier("teacher01", "127.0.0.1"), loginIdentifier("teacher01", "127.0.0.2"));
  } finally {
    if (previousSecret === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = previousSecret;
  }
});
