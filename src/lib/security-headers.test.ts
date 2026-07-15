import assert from "node:assert/strict";
import test from "node:test";

import { securityHeaders } from "./security-headers.ts";

test("applies browser security policy to every environment", () => {
  const headers = new Map(securityHeaders(false).map(({ key, value }) => [key, value]));

  assert.match(headers.get("Content-Security-Policy") ?? "", /frame-ancestors 'none'/);
  assert.match(headers.get("Content-Security-Policy") ?? "", /object-src 'none'/);
  assert.equal(headers.get("X-Frame-Options"), "DENY");
  assert.equal(headers.get("X-Robots-Tag"), "noindex, nofollow, noarchive");
  assert.equal(headers.has("Strict-Transport-Security"), false);
});

test("enables HSTS only for production", () => {
  const headers = new Map(securityHeaders(true).map(({ key, value }) => [key, value]));

  assert.match(headers.get("Strict-Transport-Security") ?? "", /includeSubDomains/);
});
