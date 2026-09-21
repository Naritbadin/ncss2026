"use client";

import { CheckCircle2, RefreshCw, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

type ConnectionState = "online" | "offline" | "restored";

export function ServiceWorkerRegister() {
  const [connectionState, setConnectionState] = useState<ConnectionState>("online");

  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    let cancelled = false;
    let restoredTimer: ReturnType<typeof setTimeout> | undefined;
    let registration: ServiceWorkerRegistration | undefined;

    const handleOffline = () => {
      if (restoredTimer) clearTimeout(restoredTimer);
      setConnectionState("offline");
    };
    const handleOnline = () => {
      if (restoredTimer) clearTimeout(restoredTimer);
      setConnectionState("restored");
      restoredTimer = setTimeout(() => setConnectionState("online"), 5_000);
      void registration?.update().catch(() => undefined);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void registration?.update().catch(() => undefined);
      }
    };
    setConnectionState(navigator.onLine ? "online" : "offline");
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const register = () => {
      if (cancelled) return;
      navigator.serviceWorker.register("/sw.js")
        .then((registeredWorker) => {
          if (cancelled) return;
          registration = registeredWorker;
          return registeredWorker.update();
        })
        .catch(() => {
          // PWA registration should never block the core school workflows.
        });
    };
    if (document.readyState === "complete") register();
    else {
      window.addEventListener("load", register, { once: true });
    }
    return () => {
      cancelled = true;
      if (restoredTimer) clearTimeout(restoredTimer);
      window.removeEventListener("load", register);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  if (connectionState === "online") return null;

  const isOffline = connectionState === "offline";

  return (
    <aside
      className="pwa-lifecycle-notice"
      aria-atomic="true"
      aria-live={isOffline ? "assertive" : "polite"}
      data-state={isOffline ? "offline" : "restored"}
    >
      <div className="pwa-lifecycle-icon" aria-hidden="true">
        {isOffline ? <WifiOff /> : <CheckCircle2 />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {isOffline ? "ขณะนี้ไม่ได้เชื่อมต่ออินเทอร์เน็ต" : "กลับมาออนไลน์แล้ว"}
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {isOffline
            ? "ยังดูหน้าปัจจุบันได้ แต่ต้องเชื่อมต่อก่อนบันทึกหรือเปิดข้อมูลใหม่"
            : "โหลดข้อมูลล่าสุดได้ทันที"}
        </p>
      </div>
      <div className="pwa-lifecycle-actions">
        {isOffline ? null : (
          <Button size="sm" variant="outline" onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            โหลดล่าสุด
          </Button>
        )}
      </div>
    </aside>
  );
}
