import assert from "node:assert/strict";
import test from "node:test";

import { validPushSubscription } from "./push-subscription.ts";

const keys = { p256dh: "a".repeat(87), auth: "b".repeat(22) };

test("only known HTTPS browser push services are accepted", () => {
  assert.equal(validPushSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys }), true);
  assert.equal(validPushSubscription({ endpoint: "https://web.push.apple.com/abc", keys }), true);
  assert.equal(validPushSubscription({ endpoint: "https://wns2-by3p.notify.windows.com/w/?token=abc", keys }), true);
  assert.equal(validPushSubscription({ endpoint: "https://wns2-by3p.notify.windows.com.evil.test/w/?token=abc", keys }), false);
  assert.equal(validPushSubscription({ endpoint: "https://wns2-by3p.notify.windows.com:444/w/?token=abc", keys }), false);
  assert.equal(validPushSubscription({ endpoint: "http://127.0.0.1/send", keys }), false);
  assert.equal(validPushSubscription({ endpoint: "https://fcm.googleapis.com.evil.test/send", keys }), false);
  assert.equal(validPushSubscription({ endpoint: "https://fcm.googleapis.com:444/send", keys }), false);
});
