"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarCheck,
  ClipboardList,
  Home,
  IdCard,
  UserRound,
} from "lucide-react";

import { activeStudentNavigationHref } from "@/lib/student-navigation";
import { cn } from "@/lib/utils";

const navigationItems = [
  { href: "/student", label: "หน้าหลัก", icon: Home },
  { href: "/student/attendance", label: "การมาเรียน", icon: CalendarCheck },
  { href: "/student/profile", label: "โปรไฟล์", icon: UserRound },
  { href: "/student/card", label: "บัตรนักเรียน", icon: IdCard },
  { href: "/student/sdq", label: "แบบประเมิน SDQ", icon: ClipboardList },
  { href: "/student/sdq/results", label: "ผล SDQ", icon: BarChart3 },
];

export function StudentNavigation({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const activeHref = activeStudentNavigationHref(pathname);

  return navigationItems.map((item) => {
    const active = item.href === activeHref;
    const Icon = item.icon;

    return (
      <Link
        aria-current={active ? "page" : undefined}
        className={cn(
          mobile
            ? "flex min-h-14 min-w-20 flex-1 flex-col items-center justify-center gap-1 rounded-md px-2 text-center text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            : "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
          active
            ? "bg-brand-soft text-brand-foreground shadow-sm ring-1 ring-inset ring-brand-border"
            : "text-muted-foreground hover:bg-brand-soft hover:text-brand-foreground",
        )}
        href={item.href}
        key={item.href}
      >
        <Icon className={mobile ? "h-5 w-5 shrink-0" : "h-5 w-5 shrink-0"} aria-hidden="true" />
        <span className={mobile ? "max-w-full truncate" : "truncate"}>{item.label}</span>
      </Link>
    );
  });
}
