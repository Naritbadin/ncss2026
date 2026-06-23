import Image from "next/image";
import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { KeyRound, UserRound } from "lucide-react";

import { logoutAction } from "@/actions/auth";
import { DashboardNavLink, DashboardRouteHeader, type IconName } from "@/components/dashboard-shell-client";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

const navItems: Array<{ group: string; href: string; label: string; icon: IconName }> = [
  {
    group: "งานประจำวัน",
    href: "/teacher",
    label: "หน้าแรก",
    icon: "layout",
  },
  {
    group: "งานประจำวัน",
    href: "/homeroom",
    label: "เช็คชื่อโฮมรูม",
    icon: "clipboard-check",
  },
  {
    group: "งานประจำวัน",
    href: "/admin",
    label: "ระบบธุรการ",
    icon: "shield",
  },
  {
    group: "Dashboard",
    href: "/executive",
    label: "Dashboard ผู้บริหาร",
    icon: "bar-chart",
  },
  {
    group: "รายงาน",
    href: "/reports/attendance",
    label: "การมาเรียน",
    icon: "bar-chart",
  },
  {
    group: "รายงาน",
    href: "/reports/staff",
    label: "รายงานบุคลากร",
    icon: "briefcase",
  },
  {
    group: "ข้อมูล",
    href: "/people",
    label: "ข้อมูลปัจจุบัน",
    icon: "users",
  },
  {
    group: "งานประจำวัน",
    href: "/calendar",
    label: "ปฏิทินโรงเรียน",
    icon: "calendar",
  },
  {
    group: "ระบบ",
    href: "/admin/settings",
    label: "ตั้งค่าระบบ",
    icon: "settings",
  },
  {
    group: "ทะเบียน",
    href: "/admin/people",
    label: "ทะเบียนกลาง",
    icon: "users",
  },
  {
    group: "ทะเบียน",
    href: "/admin/academic-year",
    label: "ปีการศึกษา",
    icon: "graduation",
  },
  {
    group: "ทะเบียน",
    href: "/admin/lifecycle",
    label: "งานทะเบียนประจำปี",
    icon: "user-plus",
  },
  {
    group: "ระบบ",
    href: "/admin/data-health",
    label: "ตรวจสุขภาพข้อมูล",
    icon: "database-zap",
  },
  {
    group: "ทะเบียน",
    href: "/admin/import-export",
    label: "Import/Export",
    icon: "upload",
  },
  {
    group: "ระบบ",
    href: "/admin/audit",
    label: "Audit Log",
    icon: "clipboard-list",
  },
  {
    group: "ระบบ",
    href: "/admin/master-data",
    label: "ข้อมูลหลัก",
    icon: "database",
  },
];

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await requireUser();
  const [statusRows] = user.role === "teacher"
    ? await db.execute<RowDataPacket[]>(
        `SELECT employment_status FROM teachers WHERE user_id=:userId LIMIT 1`,
        { userId: user.id },
      )
    : [[] as RowDataPacket[], []];
  const inactiveTeacher = user.role === "teacher"
    && Boolean(statusRows[0]?.employment_status)
    && statusRows[0].employment_status !== "ปฏิบัติงาน";
  const visibleNavItems = navItems.filter((item) => {
    if (inactiveTeacher) {
      return false;
    }
    if (user.role === "executive") {
      return item.href === "/executive" || item.href.startsWith("/reports/") || item.href === "/calendar";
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
      : ["/executive", "/reports/attendance", "/reports/staff", "/calendar"];
  const mobileNavItems = visibleNavItems.filter((item) => mobileHrefs.includes(item.href));
  const navGroups = Array.from(new Set(visibleNavItems.map((item) => item.group))).map((group) => ({
    group,
    items: visibleNavItems.filter((item) => item.group === group),
  }));

  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r bg-white text-card-foreground lg:flex">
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
        <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 pb-6">
          {navGroups.map((group) => (
            <div className="space-y-1" key={group.group}>
              <p className="px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.group}</p>
              {group.items.map((item) => (
                <DashboardNavLink href={item.href} icon={item.icon} key={item.href} label={item.label} />
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 border-b bg-white/95 text-card-foreground backdrop-blur-sm">
          <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <DashboardRouteHeader />
            <div className="flex items-center gap-2">
              {!inactiveTeacher ? (
                <div className="flex items-center gap-1">
                  <Link
                    className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-white px-2 text-sm font-medium shadow-sm transition-colors hover:bg-muted sm:px-3"
                    href="/account/profile"
                    title="โปรไฟล์ของฉัน"
                  >
                    <UserRound className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden md:inline">โปรไฟล์ของฉัน</span>
                  </Link>
                  <Link
                    className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-white px-2 text-sm font-medium shadow-sm transition-colors hover:bg-muted sm:px-3"
                    href="/account/password"
                    title="รหัสผ่าน"
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden md:inline">รหัสผ่าน</span>
                  </Link>
                </div>
              ) : null}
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
            {mobileNavItems.map((item) => (
              <DashboardNavLink href={item.href} icon={item.icon} key={item.href} label={item.label} mobile />
            ))}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 py-6 text-card-foreground sm:px-6 sm:py-8 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
