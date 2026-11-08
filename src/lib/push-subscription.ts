const allowedHosts = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
]);

export type BrowserPushSubscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

export function validPushSubscription(value: unknown): value is BrowserPushSubscription {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<BrowserPushSubscription>;
  if (typeof item.endpoint !== "string" || item.endpoint.length > 2048 || !item.keys) return false;
  const { p256dh, auth } = item.keys;
  if (typeof p256dh !== "string" || typeof auth !== "string") return false;
  if (!/^[A-Za-z0-9_-]{80,130}$/.test(p256dh) || !/^[A-Za-z0-9_-]{10,50}$/.test(auth)) return false;
  try {
    const url = new URL(item.endpoint);
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && (allowedHosts.has(url.hostname) || url.hostname.endsWith(".notify.windows.com"));
  } catch {
    return false;
  }
}
