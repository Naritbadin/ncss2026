const CACHE_VERSION = "ncss-pwa-v5";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const OFFLINE_URL = "/offline.html";
const PRECACHE_URLS = [
  OFFLINE_URL,
  "/icon.png",
  "/apple-icon.png",
  "/ncss-logo.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) =>
      Promise.all(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: "reload" })),
        ),
      ),
    ),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("ncss-pwa-") && key !== STATIC_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isSafeStaticAsset(url) {
  // Never cache authenticated pages, APIs, reports, or user-uploaded files.
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/_next/static/") ||
      url.pathname === "/icon.png" ||
      url.pathname === "/apple-icon.png" ||
      url.pathname === "/ncss-logo.png" ||
      url.pathname === "/bg-login.jpg")
  );
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(STATIC_CACHE);
    cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Next dev reuses chunk URLs across rebuilds; cached chunks can break the new page.
  if (
    (self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1") &&
    url.pathname.startsWith("/_next/static/")
  ) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedOfflinePage = await caches.match(OFFLINE_URL);
        return cachedOfflinePage ?? new Response("Offline", { status: 503 });
      }),
    );
    return;
  }

  if (isSafeStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
  }
});

self.addEventListener("push", (event) => {
  let message;
  try {
    message = event.data?.json();
  } catch {
    message = null;
  }
  const href = typeof message?.href === "string" && message.href.startsWith("/") && !message.href.startsWith("//")
    ? message.href : "/notifications";
  event.waitUntil(self.registration.showNotification(
    typeof message?.title === "string" ? message.title : "NCSS 2026",
    {
      body: typeof message?.body === "string" ? message.body : "มีรายการใหม่ให้ตรวจสอบ",
      icon: "/ncss-logo.png",
      badge: "/ncss-logo.png",
      data: { href },
      tag: typeof message?.id === "number" ? `ncss-${message.id}` : undefined,
    },
  ));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = event.notification.data?.href ?? "/notifications";
  const destination = new URL(href, self.location.origin);
  if (destination.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (existing) {
      await existing.navigate(destination.href);
      await existing.focus();
    } else {
      await self.clients.openWindow(destination.href);
    }
  })());
});
