"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";

import { Button } from "@/components/ui/button";

type PushState = "loading" | "insecure" | "unsupported" | "unconfigured" | "blocked" | "ready" | "enabled" | "error";

function applicationKey(value: string) {
  const padded = `${value.replace(/-/g, "+").replace(/_/g, "/")}${"=".repeat((4 - value.length % 4) % 4)}`;
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

export function PushNotificationControl({
  onStateChange,
  refreshKey = 0,
}: {
  onStateChange?: (state: PushState) => void;
  refreshKey?: number;
} = {}) {
  const [state, setState] = useState<PushState>("loading");
  const [publicKey, setPublicKey] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!window.isSecureContext) {
        setState("insecure");
        return;
      }
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState("unsupported");
        return;
      }
      try {
        const response = await fetch("/api/notifications/subscription", { cache: "no-store" });
        if (!response.ok) throw new Error("config");
        const result = await response.json();
        if (cancelled) return;
        setPublicKey(result.publicKey ?? "");
        const registration = await navigator.serviceWorker.getRegistration("/sw.js");
        const browserSubscribed = Boolean(await registration?.pushManager.getSubscription());
        if (cancelled) return;
        if (!result.configured) setState("unconfigured");
        else if (Notification.permission === "denied") setState("blocked");
        else setState(Notification.permission === "granted" && result.subscribed && browserSubscribed ? "enabled" : "ready");
      } catch {
        if (!cancelled) setState("error");
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [refreshKey]);

  useEffect(() => {
    onStateChange?.(state);
  }, [onStateChange, state]);

  async function enable() {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "ready");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js");
      const subscription = await registration.pushManager.getSubscription()
        ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationKey(publicKey) });
      const response = await fetch("/api/notifications/subscription", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(subscription.toJSON()),
      });
      if (!response.ok) throw new Error("subscription");
      setState("enabled");
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const response = await fetch("/api/notifications/subscription", { method: "DELETE" });
      if (!response.ok) throw new Error("unsubscribe");
      const registration = await navigator.serviceWorker.getRegistration("/sw.js");
      await (await registration?.pushManager.getSubscription())?.unsubscribe();
      setState("ready");
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  }

  const detail = {
    loading: "กำลังตรวจการตั้งค่าอุปกรณ์…",
    insecure: "เปิดรับ Push ได้เมื่อเข้าเว็บผ่าน HTTPS; ลิงก์ Local ที่เป็น IP ใช้ทดสอบหน้าจอได้เท่านั้น",
    unsupported: "อุปกรณ์หรือเบราว์เซอร์นี้ยังไม่รองรับ Push หากใช้ iPhone ให้เพิ่มเว็บลงหน้าจอหลักก่อน",
    unconfigured: "ระบบยังไม่เปิดการส่ง Push บนเซิร์ฟเวอร์ แต่รายการแจ้งเตือนในเว็บยังใช้งานได้",
    blocked: "อุปกรณ์บล็อกการแจ้งเตือนอยู่ กรุณาเปิดสิทธิ์จากการตั้งค่าของเครื่อง",
    ready: "เปิดเพื่อรับการเตือนบนเครื่องนี้ แม้ไม่ได้เปิดหน้าเว็บอยู่",
    enabled: "เครื่องนี้เปิดรับ Push แล้ว สามารถปิดได้ทุกเมื่อ",
    error: "เปิดการแจ้งเตือนไม่สำเร็จ กรุณาลองอีกครั้ง หากยังไม่สำเร็จให้แจ้งผู้ดูแลระบบ",
  }[state];

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-medium">แจ้งเตือนบนเครื่องนี้</p>
        <p className="mt-1 text-sm text-muted-foreground" role="status">{detail}</p>
      </div>
      {state === "enabled" ? (
        <Button className="shrink-0" disabled={busy} onClick={() => void disable()} type="button" variant="outline">
          <BellOff className="h-4 w-4" />{busy ? "กำลังปิด…" : "ปิดบนเครื่องนี้"}
        </Button>
      ) : state === "ready" || state === "error" ? (
        <Button className="shrink-0" disabled={busy || !publicKey} onClick={() => void enable()} type="button">
          <Bell className="h-4 w-4" />{busy ? "กำลังเปิด…" : "เปิดการแจ้งเตือน"}
        </Button>
      ) : null}
    </div>
  );
}
