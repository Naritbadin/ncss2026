import { createHmac } from "node:crypto";

function rateLimitSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required");
  return secret;
}

export function loginIdentifier(username: string, ipAddress: string) {
  return createHmac("sha256", rateLimitSecret())
    .update(`${username.toLowerCase()}|${ipAddress}`)
    .digest("hex");
}
