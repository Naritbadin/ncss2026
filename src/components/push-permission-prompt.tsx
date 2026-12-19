"use client";

import { useEffect, useRef, useState } from "react";
import { BellRing, X } from "lucide-react";

import { PushNotificationControl } from "@/components/push-notification-control";
import { Button } from "@/components/ui/button";

type PushState = "loading" | "insecure" | "unsupported" | "unconfigured" | "blocked" | "ready" | "enabled" | "error";

export function PushPermissionPrompt({ children }: { children: React.ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<PushState>("loading");
  const [dismissed, setDismissed] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const needsPrompt = state === "ready" || state === "blocked" || state === "error";
  const open = needsPrompt && !dismissed;

  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState !== "visible") return;
      // Returning to the app is a new opportunity to opt in, but do not stack dialogs.
      if (!document.querySelector("dialog[open]")) setDismissed(false);
      setRefreshKey((value) => value + 1);
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  function dismiss() {
    dialogRef.current?.close();
    setDismissed(true);
  }

  return (
    <>
      <dialog
        aria-describedby="push-permission-description"
        aria-labelledby="push-permission-title"
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] max-w-none overflow-y-auto rounded-xl border-0 bg-surface p-0 text-card-foreground shadow-xl backdrop:bg-black/45"
        onCancel={(event) => { event.preventDefault(); dismiss(); }}
        onClose={() => setDismissed(true)}
        ref={dialogRef}
      >
        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand ring-1 ring-brand-border">
              <BellRing className="h-5 w-5" aria-hidden="true" />
            </span>
            <Button aria-label="ไว้ภายหลัง" onClick={dismiss} size="icon" type="button" variant="ghost">
              <X className="h-5 w-5" aria-hidden="true" />
            </Button>
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-semibold" id="push-permission-title">เปิดรับการแจ้งเตือน</h2>
            <p className="text-sm text-muted-foreground" id="push-permission-description">
              รับการเตือนลงเวลา เช็กชื่อ และข่าวสำคัญบนเครื่องนี้ แม้ไม่ได้เปิดแอปอยู่
            </p>
          </div>
          <PushNotificationControl onStateChange={setState} refreshKey={refreshKey} />
          {state === "blocked" ? (
            <p className="rounded-lg bg-muted px-3 py-2 text-sm text-card-foreground">
              หากเคยบล็อกไว้ ให้เปิดสิทธิ์การแจ้งเตือนของเว็บไซต์นี้ในการตั้งค่า Chrome แล้วกลับมาที่แอป
            </p>
          ) : null}
          <div className="flex justify-end border-t pt-4">
            <Button onClick={dismiss} type="button" variant="outline">ไว้ภายหลัง</Button>
          </div>
        </div>
      </dialog>
      {dismissed && needsPrompt ? (
        <aside aria-label="สถานะการแจ้งเตือน" className="campus-container pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-border bg-brand-soft/50 px-4 py-2 text-sm">
            <p>เครื่องนี้ยังไม่ได้เปิดรับการแจ้งเตือน</p>
            <Button onClick={() => setDismissed(false)} size="sm" type="button" variant="outline">
              {state === "blocked" ? "ดูวิธีเปิดสิทธิ์" : "เปิดรับการแจ้งเตือน"}
            </Button>
          </div>
        </aside>
      ) : null}
      {state !== "loading" && !open ? children : null}
    </>
  );
}
