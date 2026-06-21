"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Database,
  DatabaseZap,
  GraduationCap,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Upload,
  UserPlus,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

type NavLinkProps = {
  href: string;
  icon: IconName;
  label: string;
  mobile?: boolean;
};

export type IconName =
  | "bar-chart"
  | "briefcase"
  | "calendar"
  | "clipboard-check"
  | "clipboard-list"
  | "database"
  | "database-zap"
  | "graduation"
  | "layout"
  | "settings"
  | "shield"
  | "upload"
  | "user-plus"
  | "users";

const icons: Record<IconName, LucideIcon> = {
  "bar-chart": BarChart3,
  briefcase: BriefcaseBusiness,
  calendar: CalendarDays,
  "clipboard-check": ClipboardCheck,
  "clipboard-list": ClipboardList,
  database: Database,
  "database-zap": DatabaseZap,
  graduation: GraduationCap,
  layout: LayoutDashboard,
  settings: Settings,
  shield: ShieldCheck,
  upload: Upload,
  "user-plus": UserPlus,
  users: UsersRound,
};

const routeMeta = [
  { href: "/teacher", section: "งานประจำวัน", title: "หน้าแรกครู" },
  { href: "/homeroom", section: "งานประจำวัน", title: "เช็คชื่อโฮมรูม" },
  { href: "/admin/academic-year", section: "ทะเบียน", title: "ปีการศึกษา" },
  { href: "/admin/lifecycle", section: "ทะเบียน", title: "งานทะเบียนประจำปี" },
  { href: "/admin/import-export", section: "ทะเบียน", title: "Import/Export" },
  { href: "/admin/people", section: "ทะเบียน", title: "ทะเบียนกลาง" },
  { href: "/admin/data-health", section: "ระบบ", title: "ตรวจสุขภาพข้อมูล" },
  { href: "/admin/master-data", section: "ระบบ", title: "ข้อมูลหลัก" },
  { href: "/admin/settings", section: "ระบบ", title: "ตั้งค่าระบบ" },
  { href: "/admin/audit", section: "ระบบ", title: "Audit Log" },
  { href: "/admin", section: "งานประจำวัน", title: "ระบบธุรการ" },
  { href: "/executive", section: "Dashboard", title: "Dashboard ผู้บริหาร" },
  { href: "/reports/attendance", section: "รายงาน", title: "การมาเรียน" },
  { href: "/reports/staff", section: "รายงาน", title: "รายงานบุคลากร" },
  { href: "/people", section: "ข้อมูล", title: "ข้อมูลปัจจุบัน" },
  { href: "/calendar", section: "งานประจำวัน", title: "ปฏิทินโรงเรียน" },
  { href: "/account/profile", section: "บัญชีของฉัน", title: "โปรไฟล์ของฉัน" },
  { href: "/account/password", section: "บัญชีของฉัน", title: "เปลี่ยนรหัสผ่าน" },
];

function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function currentRoute(pathname: string) {
  return routeMeta
    .filter((item) => isActive(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0] ?? routeMeta[0];
}

export function DashboardRouteHeader() {
  const pathname = usePathname();
  const route = currentRoute(pathname);

  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground sm:text-sm">
        <span className="truncate">ระบบภายในโรงเรียน</span>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate font-medium text-[#39766b]">{route.section}</span>
      </div>
      <h1 className="truncate font-semibold">{route.title}</h1>
    </div>
  );
}

export function DashboardNavLink({ href, icon: Icon, label, mobile = false }: NavLinkProps) {
  const pathname = usePathname();
  const active = isActive(pathname, href);
  const IconComponent = icons[Icon];

  if (mobile) {
    return (
      <Link
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 border-r px-1 text-center text-[11px] font-medium transition-colors last:border-r-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
          active
            ? "bg-accent text-accent-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-card-foreground",
        )}
        href={href}
      >
        <IconComponent className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="max-w-full truncate">{label}</span>
      </Link>
    );
  }

  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        active
          ? "bg-accent text-accent-foreground shadow-sm ring-1 ring-inset ring-[#d7ebe6]"
          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
      )}
      href={href}
    >
      <IconComponent className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </Link>
  );
}
