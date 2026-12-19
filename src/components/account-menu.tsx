"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ChevronDown, KeyRound, LogOut, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { SubmitButton } from "@/components/ui/submit-button";
import type { StaffRole } from "@/lib/auth";
import { staffInitials } from "@/lib/staff-navigation";
import { cn } from "@/lib/utils";

const roleLabels: Record<StaffRole, string> = {
  admin: "ผู้ดูแลระบบ",
  executive: "ผู้บริหาร",
  teacher: "ครู",
  trainee: "นักศึกษาฝึกสอน",
};

type AccountMenuProps = {
  firstname: string;
  fullName: string;
  lastname: string;
  logoutAction: () => Promise<void>;
  role: StaffRole;
  username: string;
};

export function AccountMenu({
  firstname,
  fullName,
  lastname,
  logoutAction,
  role,
  username,
}: AccountMenuProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const initials = staffInitials(firstname, lastname);
  const roleLabel = roleLabels[role] ?? role;

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="เมนูบัญชีผู้ใช้"
        className="inline-flex h-11 min-w-11 items-center gap-2 rounded-lg border border-input bg-card px-2 text-left shadow-sm transition-colors hover:border-brand-border-strong hover:bg-brand-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-2.5"
        onClick={() => setOpen((current) => !current)}
        ref={triggerRef}
        type="button"
      >
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-foreground"
        >
          {initials}
        </span>
        <span className="hidden min-w-0 sm:block">
          <span
            className="block max-w-36 truncate text-sm font-medium leading-tight text-foreground"
            data-sensitive-identity=""
          >
            {fullName}
          </span>
          <span
            className="block max-w-36 truncate text-xs leading-tight text-muted-foreground"
            data-sensitive-identity=""
          >
            {username}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150",
            open && "rotate-180",
          )}
        />
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-[0_14px_40px_rgb(24_34_56/14%)]">
          <div className="border-b border-border px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-foreground" data-sensitive-identity="">
              {fullName}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="shrink-0 whitespace-nowrap rounded-md bg-brand-soft px-2 py-0.5 font-medium text-brand-foreground">
                {roleLabel}
              </span>
              <span className="min-w-0 truncate" data-sensitive-identity="">
                {username}
              </span>
            </div>
          </div>

          <div aria-label="การตั้งค่าบัญชี" className="mt-1 space-y-0.5" role="menu">
            <Link
              className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-foreground transition-colors hover:bg-brand-soft hover:text-brand-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              href="/account/profile"
              onClick={() => setOpen(false)}
              role="menuitem"
            >
              <UserRound aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>โปรไฟล์ของฉัน</span>
            </Link>
            <Link
              className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-foreground transition-colors hover:bg-brand-soft hover:text-brand-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              href="/account/password"
              onClick={() => setOpen(false)}
              role="menuitem"
            >
              <KeyRound aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>เปลี่ยนรหัสผ่าน</span>
            </Link>
            <Link
              className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-foreground transition-colors hover:bg-brand-soft hover:text-brand-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              href="/notifications"
              onClick={() => setOpen(false)}
              role="menuitem"
            >
              <Bell aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>การแจ้งเตือน</span>
            </Link>
          </div>

          <form action={logoutAction} className="mt-1 border-t border-border pt-1">
            <SubmitButton
              className="w-full justify-start rounded-lg px-3 text-destructive hover:bg-destructive/10 hover:text-destructive"
              pendingText="กำลังออกจากระบบ"
              variant="ghost"
            >
              <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
              ออกจากระบบ
            </SubmitButton>
          </form>
        </div>
      ) : null}
    </div>
  );
}
