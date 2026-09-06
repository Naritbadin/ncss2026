import Link from "next/link";
import { KeyRound, UserRound } from "lucide-react";

import { logoutAction } from "@/actions/auth";
import { AnnouncementPopup } from "@/components/announcement-popup";
import {
  DashboardNavLink,
  DashboardRouteHeader,
  MobileDashboardNavigation,
  type IconName,
} from "@/components/dashboard-shell-client";
import { SchoolHomeLink } from "@/components/school-home-link";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole, type StaffRole } from "@/lib/auth";
import { getPopupAnnouncements } from "@/lib/announcement-data";
import { getPopupCalendarEvents } from "@/lib/daily-popup-data";
import { getSchoolProfile, schoolShortName } from "@/lib/school-profile";
import { staffHomePathForRole } from "@/lib/staff-home";

type NavItem = {
  group: string;
  href: string;
  icon: IconName;
  label: string;
  mobileLabel?: string;
  roles: StaffRole[];
};

const navItems: NavItem[] = [
  {
    group: "งานของฉัน",
    href: "/teacher",
    label: "งานวันนี้",
    icon: "layout",
    roles: ["admin", "teacher", "trainee"],
  },
  {
    group: "งานของฉัน",
    href: "/homeroom",
    label: "เช็คชื่อนักเรียน",
    mobileLabel: "เช็คชื่อ",
    icon: "clipboard-check",
    roles: ["admin", "teacher", "trainee"],
  },
  {
    group: "งานธุรการวันนี้",
    href: "/admin",
    label: "ตรวจงานวันนี้",
    mobileLabel: "ธุรการ",
    icon: "shield",
    roles: ["admin"],
  },
  {
    group: "ภาพรวมผู้บริหาร",
    href: "/executive",
    label: "ภาพรวมโรงเรียน",
    mobileLabel: "ภาพรวม",
    icon: "bar-chart",
    roles: ["admin", "executive"],
  },
  {
    group: "รายงาน",
    href: "/reports/attendance",
    label: "รายงานการมาเรียน",
    mobileLabel: "มาเรียน",
    icon: "bar-chart",
    roles: ["admin", "executive"],
  },
  {
    group: "รายงาน",
    href: "/reports/staff",
    label: "รายงานบุคลากร",
    mobileLabel: "บุคลากร",
    icon: "briefcase",
    roles: ["admin", "executive"],
  },
  {
    group: "รายงาน",
    href: "/reports/sdq",
    label: "รายงาน SDQ",
    mobileLabel: "SDQ",
    icon: "bar-chart",
    roles: ["admin", "executive"],
  },
  {
    group: "งานของฉัน",
    href: "/reports/attendance",
    label: "สรุปห้องที่ปรึกษา",
    mobileLabel: "สรุปห้อง",
    icon: "bar-chart",
    roles: ["teacher", "trainee"],
  },
  {
    group: "งานของฉัน",
    href: "/reports/staff",
    label: "ประวัติลงเวลาของฉัน",
    mobileLabel: "ลงเวลา",
    icon: "briefcase",
    roles: ["teacher", "trainee"],
  },
  {
    group: "ข้อมูล",
    href: "/sdq/teacher",
    label: "แบบประเมิน SDQ",
    mobileLabel: "SDQ",
    icon: "clipboard-list",
    roles: ["admin", "teacher", "trainee"],
  },
  {
    group: "ข้อมูล",
    href: "/people",
    label: "ค้นหาข้อมูลพื้นฐาน",
    mobileLabel: "ค้นหา",
    icon: "users",
    roles: ["admin", "executive", "teacher", "trainee"],
  },
  {
    group: "ข้อมูล",
    href: "/information",
    label: "สารสนเทศ",
    mobileLabel: "สารสนเทศ",
    icon: "bar-chart",
    roles: ["admin", "executive", "teacher", "trainee"],
  },
  {
    group: "ข้อมูล",
    href: "/student-care",
    label: "ดูแลช่วยเหลือนักเรียน",
    mobileLabel: "ดูแลนักเรียน",
    icon: "heart-handshake",
    roles: ["admin", "executive", "teacher", "trainee"],
  },
  {
    group: "งานและเอกสาร",
    href: "/calendar",
    label: "ปฏิทินโรงเรียน",
    icon: "calendar",
    roles: ["admin", "executive", "teacher", "trainee"],
  },
  {
    group: "งานและเอกสาร",
    href: "/work",
    label: "งาน",
    icon: "briefcase",
    roles: ["admin", "executive", "teacher", "trainee"],
  },
  {
    group: "งานและเอกสาร",
    href: "/incoming-documents",
    label: "หนังสือเข้า",
    icon: "clipboard-list",
    roles: ["admin", "executive"],
  },
  {
    group: "งานและเอกสาร",
    href: "/work/archive",
    label: "คลังงาน",
    icon: "database",
    roles: ["admin", "executive", "teacher", "trainee"],
  },
  {
    group: "ช่วยเหลือ",
    href: "/help",
    label: "เริ่มใช้งาน",
    icon: "help",
    roles: ["admin", "executive", "teacher", "trainee"],
  },
  {
    group: "ระบบ",
    href: "/admin/settings",
    label: "ตั้งค่าระบบ",
    icon: "settings",
    roles: ["admin"],
  },
  {
    group: "จัดการข้อมูล",
    href: "/admin/people",
    label: "จัดการข้อมูลรายบุคคล",
    icon: "users",
    roles: ["admin"],
  },
  {
    group: "จัดการข้อมูล",
    href: "/student-access",
    label: "จัดการวันเกิดนักเรียน",
    mobileLabel: "วันเกิดนักเรียน",
    icon: "clipboard-list",
    roles: ["admin"],
  },
  {
    group: "จัดการข้อมูล",
    href: "/admin/student-care",
    label: "จัดการดูแลนักเรียน",
    mobileLabel: "ดูแลนักเรียน",
    icon: "heart-handshake",
    roles: ["admin"],
  },
  {
    group: "จัดการข้อมูล",
    href: "/admin/academic-year",
    label: "ปีการศึกษาและเลื่อนชั้น",
    icon: "graduation",
    roles: ["admin"],
  },
  {
    group: "จัดการข้อมูล",
    href: "/admin/lifecycle",
    label: "รับเข้า/ย้ายออก/จบ",
    icon: "user-plus",
    roles: ["admin"],
  },
  {
    group: "ระบบ",
    href: "/admin/data-health",
    label: "ตรวจความพร้อมข้อมูล",
    icon: "database-zap",
    roles: ["admin"],
  },
  {
    group: "จัดการข้อมูล",
    href: "/admin/sdq",
    label: "จัดการ SDQ",
    icon: "clipboard-list",
    roles: ["admin"],
  },
  {
    group: "ระบบ",
    href: "/admin/import-export",
    label: "นำเข้า/ส่งออกข้อมูล",
    icon: "upload",
    roles: ["admin"],
  },
  {
    group: "ระบบ",
    href: "/admin/audit",
    label: "ประวัติการแก้ไข",
    icon: "clipboard-list",
    roles: ["admin"],
  },
  {
    group: "ระบบ",
    href: "/admin/master-data",
    label: "ข้อมูลหลัก",
    icon: "database",
    roles: ["admin"],
  },
];

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const [school, popupAnnouncements, popupCalendarEvents] = await Promise.all([
    getSchoolProfile(),
    getPopupAnnouncements(user),
    getPopupCalendarEvents(user),
  ]);
  const homeHref = staffHomePathForRole(user.role);
  const visibleNavItems = navItems.filter((item) => item.roles.includes(user.role));
  const mobileHrefs = user.role === "admin"
    ? ["/teacher", "/homeroom", "/admin", "/information"]
    : user.role === "teacher" || user.role === "trainee"
      ? ["/teacher", "/homeroom", "/information", "/calendar"]
      : ["/executive", "/information", "/reports/attendance", "/calendar"];
  const mobileNavItems = visibleNavItems.filter((item) => mobileHrefs.includes(item.href));
  const navGroups = Array.from(new Set(visibleNavItems.map((item) => item.group))).map((group) => ({
    group,
    items: visibleNavItems.filter((item) => item.group === group),
  }));

  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-brand-border/70 bg-surface text-card-foreground lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-brand-border/60 px-5">
          <SchoolHomeLink href={homeHref} schoolName={school.nameTh} subtitle={schoolShortName(school.nameTh)} />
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
        <header className="sticky top-0 z-20 border-b border-brand-border/70 bg-surface/95 text-card-foreground backdrop-blur-sm">
          <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <SchoolHomeLink className="lg:hidden" compact href={homeHref} schoolName={school.nameTh} />
              <DashboardRouteHeader />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                <Link
                  className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-md border border-input bg-card px-2 text-sm font-medium shadow-sm transition-colors hover:border-brand-border-strong hover:bg-brand-soft sm:px-3"
                  href="/account/profile"
                  title="โปรไฟล์ของฉัน"
                >
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden md:inline">โปรไฟล์ของฉัน</span>
                </Link>
                <Link
                  className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-md border border-input bg-card px-2 text-sm font-medium shadow-sm transition-colors hover:border-brand-border-strong hover:bg-brand-soft sm:px-3"
                  href="/account/password"
                  title="รหัสผ่าน"
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden md:inline">รหัสผ่าน</span>
                </Link>
              </div>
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
          <MobileDashboardNavigation groups={navGroups} primaryItems={mobileNavItems} />
        </header>
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-7xl px-4 py-6 text-card-foreground outline-none sm:px-6 sm:py-8 lg:px-8">{children}</main>
      </div>
      <AnnouncementPopup announcements={popupAnnouncements} calendarEvents={popupCalendarEvents} calendarHref="/calendar#announcements" />
    </div>
  );
}
