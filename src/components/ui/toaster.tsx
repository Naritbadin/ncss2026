"use client";

import { useEffect } from "react";
import { toast, Toaster as Sonner } from "sonner";

export function Toaster() {
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("ncss-action-feedback");
      sessionStorage.removeItem("ncss-action-feedback");
      if (!raw) return;
      const value: unknown = JSON.parse(raw);
      if (value && typeof value === "object" && "message" in value && typeof value.message === "string" && value.message.length <= 500 && "at" in value && typeof value.at === "number" && Date.now() - value.at >= 0 && Date.now() - value.at < 30_000) {
        toast.success(value.message);
      }
    } catch { /* No stored confirmation is required for the page to function. */ }
  }, []);
  return <Sonner richColors position="top-center" closeButton />;
}
