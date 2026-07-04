"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  CircleHelp,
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
  | "help"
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
  help: CircleHelp,
  layout: LayoutDashboard,
  settings: Settings,
  shield: ShieldCheck,
  upload: Upload,
  "user-plus": UserPlus,
  users: UsersRound,
};

const routeMeta = [
  { href: "/teacher", section: "งานของฉัน", title: "งานวันนี้" },
  { href: "/homeroom", section: "งานของฉัน", title: "เช็คชื่อนักเรียน" },
  { href: "/sdq/teacher", section: "งานของฉัน", title: "แบบประเมิน SDQ" },
  { href: "/admin/academic-year", section: "จัดการข้อมูล", title: "ปีการศึกษาและเลื่อนชั้น" },
  { href: "/admin/lifecycle", section: "จัดการข้อมูล", title: "รับเข้า/ย้ายออก/จบ" },
  { href: "/admin/import-export", section: "จัดการข้อมูล", title: "นำเข้า/ส่งออกข้อมูล" },
  { href: "/admin/people", section: "จัดการข้อมูล", title: "จัดการข้อมูลรายบุคคล" },
  { href: "/admin/sdq", section: "ระบบ", title: "จัดการ SDQ" },
  { href: "/admin/data-health", section: "ระบบ", title: "ตรวจความพร้อมข้อมูล" },
  { href: "/admin/master-data", section: "ระบบ", title: "ข้อมูลหลัก" },
  { href: "/admin/settings", section: "ระบบ", title: "ตั้งค่าระบบ" },
  { href: "/admin/audit", section: "ระบบ", title: "ประวัติการแก้ไข" },
  { href: "/admin", section: "งานธุรการวันนี้", title: "ตรวจงานวันนี้" },
  { href: "/executive", section: "ภาพรวมผู้บริหาร", title: "ภาพรวมโรงเรียน" },
  { href: "/reports/attendance", section: "รายงาน", title: "รายงานการมาเรียน" },
  { href: "/reports/staff", section: "รายงาน", title: "รายงานบุคลากร" },
  { href: "/reports/sdq", section: "รายงาน", title: "รายงาน SDQ" },
  { href: "/people", section: "ข้อมูล", title: "ค้นหาข้อมูลพื้นฐาน" },
  { href: "/calendar", section: "ข้อมูล", title: "ปฏิทินโรงเรียน" },
  { href: "/help", section: "ช่วยเหลือ", title: "เริ่มใช้งาน" },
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
        <span className="truncate font-medium text-brand">{route.section}</span>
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
          "flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 border-r px-1 text-center text-xs font-medium transition-colors last:border-r-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
          active
            ? "bg-brand-soft text-brand-foreground"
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
          ? "bg-brand-soft text-brand-foreground shadow-sm ring-1 ring-inset ring-brand-border"
          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
      )}
      href={href}
    >
      <IconComponent className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </Link>
  );
}
