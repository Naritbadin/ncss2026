import Image from "next/image";
import Link from "next/link";
import {
  BarChart3,
  BriefcaseBusiness,
  CalendarDays,
  ClipboardCheck,
  Database,
  KeyRound,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  UsersRound,
} from "lucide-react";

import { logoutAction } from "@/actions/auth";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireUser } from "@/lib/auth";

const navItems = [
  {
    href: "/teacher",
    label: "หน้าแรก",
    icon: LayoutDashboard,
  },
  {
    href: "/homeroom",
    label: "เช็คชื่อโฮมรูม",
    icon: ClipboardCheck,
  },
  {
    href: "/admin",
    label: "ระบบธุรการ",
    icon: ShieldCheck,
  },
  {
    href: "/reports/attendance",
    label: "การมาเรียน",
    icon: BarChart3,
  },
  {
    href: "/reports/staff",
    label: "รายงานบุคลากร",
    icon: BriefcaseBusiness,
  },
  {
    href: "/people",
    label: "ข้อมูลปัจจุบัน",
    icon: UsersRound,
  },
  {
    href: "/calendar",
    label: "ปฏิทินโรงเรียน",
    icon: CalendarDays,
  },
  {
    href: "/account/password",
    label: "เปลี่ยนรหัสผ่าน",
    icon: KeyRound,
  },
  {
    href: "/admin/settings",
    label: "ตั้งค่าระบบ",
    icon: Settings,
  },
  {
    href: "/admin/people",
    label: "ทะเบียนกลาง",
    icon: UsersRound,
  },
  {
    href: "/admin/master-data",
    label: "ข้อมูลหลัก",
    icon: Database,
  },
];

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await requireUser();
  const visibleNavItems = navItems.filter((item) => {
    if (user.role === "executive") {
      return item.href.startsWith("/reports/") || item.href === "/calendar" || item.href === "/account/password";
    }
    if (user.role === "teacher") {
      return !item.href.startsWith("/admin");
    }
    return true;
  });
  const mobileHrefs = user.role === "admin"
    ? ["/teacher", "/homeroom", "/admin", "/reports/attendance", "/calendar"]
    : user.role === "teacher"
      ? ["/teacher", "/homeroom", "/people", "/calendar"]
      : ["/reports/attendance", "/reports/staff", "/calendar"];
  const mobileNavItems = visibleNavItems.filter((item) => mobileHrefs.includes(item.href));

  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r bg-white text-card-foreground lg:block">
        <div className="flex h-16 items-center gap-3 border-b px-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-white p-1.5">
            <Image
              alt="ตราโรงเรียนนาจานศึกษา"
              className="h-full w-full object-contain"
              height={48}
              src="/ncss-logo.png"
              width={48}
            />
          </div>
          <div>
            <p className="font-semibold">NCSS 2026</p>
            <p className="text-xs text-muted-foreground">นาจานศึกษา</p>
          </div>
        </div>
        <nav className="space-y-1 p-3">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                href={item.href}
                key={item.href}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 border-b bg-white/95 text-card-foreground backdrop-blur-sm">
          <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">ระบบภายในโรงเรียน</p>
              <h1 className="truncate font-semibold">บันทึกเวลาและเช็คชื่อรายวัน</h1>
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden px-2 text-right text-sm sm:block">
                <p className="font-medium">
                  {user.prefix}
                  {user.firstname} {user.lastname}
                </p>
                <p className="text-xs text-muted-foreground">{user.username}</p>
              </div>
              <form action={logoutAction}>
                <SubmitButton pendingText="กำลังออก" size="sm" variant="outline">
                  ออก
                </SubmitButton>
              </form>
            </div>
          </div>
          <nav
            className={`grid border-t bg-white lg:hidden ${
              mobileNavItems.length === 5
                ? "grid-cols-5"
                : mobileNavItems.length === 4
                  ? "grid-cols-4"
                  : mobileNavItems.length === 3
                    ? "grid-cols-3"
                    : "grid-cols-2"
            }`}
          >
            {mobileNavItems.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  className="flex min-h-14 flex-col items-center justify-center gap-1 border-r text-xs font-medium text-muted-foreground transition-colors last:border-r-0 hover:bg-muted"
                  href={item.href}
                  key={item.href}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 py-6 text-card-foreground sm:px-6 sm:py-8 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
