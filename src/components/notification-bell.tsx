"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { useEffect, useState } from "react";

export function NotificationBell({ count, href }: { count: number; href: string }) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(count);

  useEffect(() => setUnread(count), [count]);

  useEffect(() => {
    let mounted = true;
    async function refresh() {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/notifications/unread", { cache: "no-store" });
        if (!response.ok) return;
        const result = await response.json();
        if (mounted && Number.isSafeInteger(result.count)) setUnread(result.count);
      } catch { /* Offline: retain the last known badge count. */ }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pathname]);

  return (
    <Link
      aria-label={unread ? `การแจ้งเตือน ยังไม่ได้อ่าน ${unread} รายการ` : "การแจ้งเตือน"}
      className="relative inline-flex h-11 min-w-11 items-center justify-center rounded-md border border-input bg-card shadow-sm transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      href={href}
      title="การแจ้งเตือน"
    >
      <Bell className="h-5 w-5" aria-hidden="true" />
      {unread ? <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-brand px-1 text-center text-xs font-semibold leading-5 text-white">{unread > 99 ? "99+" : unread}</span> : null}
    </Link>
  );
}
