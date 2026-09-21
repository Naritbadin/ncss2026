"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  CalendarCheck,
  ClipboardList,
  Home,
  IdCard,
  Menu,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { activeStudentNavigationHref } from "@/lib/student-navigation";
import { cn } from "@/lib/utils";

type NavigationItem = {
  href: string;
  icon: LucideIcon;
  label: string;
  mobileLabel?: string;
  primary?: boolean;
};

const navigationItems: NavigationItem[] = [
  { href: "/student", label: "หน้าหลัก", icon: Home, primary: true },
  { href: "/student/attendance", label: "การมาเรียน", icon: CalendarCheck, primary: true },
  { href: "/student/card", label: "บัตรนักเรียน", icon: IdCard, primary: true },
  { href: "/student/sdq", label: "แบบประเมิน SDQ", mobileLabel: "SDQ", icon: ClipboardList, primary: true },
  { href: "/student/profile", label: "โปรไฟล์", icon: UserRound },
  { href: "/student/calendar", label: "ข่าวสารและปฏิทิน", icon: CalendarDays },
  { href: "/student/sdq/results", label: "ผล SDQ", icon: BarChart3 },
];

function NavigationLink({
  item,
  mobile = false,
  onNavigate,
}: {
  item: NavigationItem;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const activeHref = activeStudentNavigationHref(pathname);
  const active = item.href === activeHref;
  const Icon = item.icon;

  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={cn(
        mobile
          ? "flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 border-r px-1 text-center text-xs font-medium transition-colors last:border-r-0"
          : "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        active
          ? "bg-brand-soft text-brand-foreground shadow-sm ring-1 ring-inset ring-brand-border"
          : "text-muted-foreground hover:bg-brand-soft hover:text-brand-foreground",
      )}
      href={item.href}
      onClick={onNavigate}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="max-w-full truncate">{mobile ? item.mobileLabel ?? item.label : item.label}</span>
    </Link>
  );
}

export function StudentNavigation() {
  return navigationItems.map((item) => <NavigationLink item={item} key={item.href} />);
}

export function StudentWorkspaceNavigation() {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const activeHref = activeStudentNavigationHref(pathname);
  const primaryItems = navigationItems.filter((item) => item.primary);
  const primaryActive = primaryItems.some((item) => item.href === activeHref);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open]);

  function closeMenu() {
    dialogRef.current?.close();
  }

  return (
    <>
      <nav aria-label="เมนูนักเรียน" className="campus-navigation">
        {primaryItems.map((item) => (
          <NavigationLink item={item} key={item.href} mobile />
        ))}
        <button
          aria-expanded={open}
          aria-haspopup="dialog"
          className={cn(
            "flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-1 text-center text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40",
            open || !primaryActive
              ? "bg-brand-soft text-brand-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-card-foreground",
          )}
          onClick={() => {
            dialogRef.current?.showModal();
            setOpen(true);
          }}
          type="button"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
          <span>เพิ่มเติม</span>
        </button>
      </nav>

      <dialog
        aria-labelledby="student-more-menu-title"
        className="campus-menu fixed inset-0 m-0 ml-auto h-dvh max-h-none w-[min(22rem,calc(100vw-1.5rem))] max-w-none overflow-hidden border-0 bg-surface p-0 text-card-foreground"
        onClose={() => setOpen(false)}
        ref={dialogRef}
      >
        <div className="flex h-full min-h-0 flex-col">
          <header className="flex min-h-16 items-center justify-between gap-3 border-b px-4">
            <div>
              <p className="text-xs text-muted-foreground">ระบบนักเรียน</p>
              <h2 className="font-semibold" id="student-more-menu-title">เมนูทั้งหมด</h2>
            </div>
            <Button aria-label="ปิดเมนู" onClick={closeMenu} size="icon" type="button" variant="outline">
              <X className="h-5 w-5" aria-hidden="true" />
            </Button>
          </header>
          <nav aria-label="เมนูนักเรียนทั้งหมด" className="min-h-0 flex-1 space-y-1 overflow-y-auto p-4">
            {navigationItems.map((item) => (
              <NavigationLink item={item} key={item.href} onNavigate={closeMenu} />
            ))}
          </nav>
        </div>
      </dialog>
    </>
  );
}
