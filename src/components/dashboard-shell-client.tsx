"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  ClipboardList,
  Database,
  DatabaseZap,
  GraduationCap,
  HeartHandshake,
  KeyRound,
  LayoutDashboard,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Upload,
  UserPlus,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import {
  activeStaffNavigationHref,
  buildStaffBreadcrumbs,
  filterStaffNavigationItems,
} from "@/lib/staff-navigation";

type NavLinkProps = {
  active: boolean;
  desktopOnly?: boolean;
  href: string;
  icon: IconName;
  label: string;
  mobile?: boolean;
  onNavigate?: () => void;
};

export type MobileNavigationItem = {
  href: string;
  icon: IconName;
  keywords?: string;
  label: string;
  mobileLabel?: string;
};

type MobileNavigationGroup = {
  group: string;
  items: MobileNavigationItem[];
};

export type IconName =
  | "bar-chart"
  | "bell"
  | "briefcase"
  | "calendar"
  | "clipboard-check"
  | "clipboard-list"
  | "database"
  | "database-zap"
  | "graduation"
  | "heart-handshake"
  | "help"
  | "key"
  | "layout"
  | "settings"
  | "shield"
  | "upload"
  | "user-plus"
  | "users";

export const dashboardNavIcons: Record<IconName, LucideIcon> = {
  "bar-chart": BarChart3,
  bell: Bell,
  briefcase: BriefcaseBusiness,
  calendar: CalendarDays,
  "clipboard-check": ClipboardCheck,
  "clipboard-list": ClipboardList,
  database: Database,
  "database-zap": DatabaseZap,
  graduation: GraduationCap,
  "heart-handshake": HeartHandshake,
  help: CircleHelp,
  key: KeyRound,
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
  { href: "/student-access", section: "จัดการข้อมูล", title: "จัดการวันเกิดนักเรียน" },
  { href: "/sdq/teacher", section: "งานของฉัน", title: "แบบประเมิน SDQ" },
  { href: "/student-care", section: "ข้อมูล", title: "ระบบดูแลช่วยเหลือนักเรียน" },
  { href: "/information", section: "ข้อมูล", title: "สารสนเทศนักเรียน" },
  { href: "/admin/student-care", section: "จัดการข้อมูล", title: "จัดการระบบดูแลช่วยเหลือนักเรียน" },
  { href: "/admin/academic-year", section: "จัดการข้อมูล", title: "ปีการศึกษาและเลื่อนชั้น" },
  { href: "/admin/lifecycle/history", section: "จัดการข้อมูล", title: "ประวัติการเปลี่ยนสถานะ" },
  { href: "/admin/lifecycle", section: "จัดการข้อมูล", title: "รับเข้า/ย้ายออก/จบ" },
  { href: "/admin/import-export", section: "จัดการข้อมูล", title: "นำเข้า/ส่งออกข้อมูล" },
  { href: "/admin/people", section: "จัดการข้อมูล", title: "จัดการข้อมูลรายบุคคล" },
  { href: "/admin/student-numbers", section: "จัดการข้อมูล", title: "จัดเลขที่นักเรียน" },
  { href: "/admin/student-prefixes", section: "จัดการข้อมูล", title: "จัดการคำนำหน้านักเรียน" },
  { href: "/admin/passwords", section: "ระบบ", title: "รีเซ็ตรหัสผ่านครู" },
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
  { href: "/incoming-documents", section: "งานและเอกสาร", title: "หนังสือเข้า" },
  { href: "/work/archive", section: "งานและเอกสาร", title: "คลังงาน" },
  { href: "/work", section: "งานและเอกสาร", title: "งาน" },
  { href: "/people", section: "ข้อมูล", title: "ค้นหาข้อมูลพื้นฐาน" },
  { href: "/calendar", section: "งานและเอกสาร", title: "ปฏิทินโรงเรียน" },
  { href: "/help", section: "ช่วยเหลือ", title: "เริ่มใช้งาน" },
  { href: "/account/profile", section: "บัญชีของฉัน", title: "โปรไฟล์ของฉัน" },
  { href: "/account/password", section: "บัญชีของฉัน", title: "เปลี่ยนรหัสผ่าน" },
  { href: "/notifications", section: "บัญชีของฉัน", title: "การแจ้งเตือน" },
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
    <div className="min-w-0 border-l border-border pl-4">
      <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground sm:text-sm">
        <span className="truncate">{route.section}</span>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate font-medium text-foreground">{route.title}</span>
      </div>
    </div>
  );
}

export function DashboardBreadcrumb({ homeHref }: { homeHref: string }) {
  const pathname = usePathname();
  const crumbs = buildStaffBreadcrumbs(pathname, homeHref);

  if (!crumbs.length) return null;

  return (
    <nav aria-label="เส้นทางหน้าปัจจุบัน" className="mb-4 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
      {crumbs.map((crumb, index) => {
        const isLast = index === crumbs.length - 1;
        return (
          <span className="inline-flex min-w-0 items-center gap-1.5" key={`${crumb.href ?? crumb.label}-${index}`}>
            {index > 0 ? <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> : null}
            {crumb.href && !isLast ? (
              <Link
                className="rounded-sm transition-colors hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                href={crumb.href}
              >
                {crumb.label}
              </Link>
            ) : (
              <span aria-current="page" className="truncate font-medium text-foreground">
                {crumb.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export function DashboardNavLink({
  active,
  desktopOnly = false,
  href,
  icon: Icon,
  label,
  mobile = false,
  onNavigate,
}: NavLinkProps) {
  const IconComponent = dashboardNavIcons[Icon];

  if (mobile) {
    return (
      <Link
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 border-r px-1 text-center text-xs font-medium transition-colors last:border-r-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
          desktopOnly && "campus-nav-desktop-only",
          active
            ? "bg-brand-soft text-brand-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-card-foreground",
        )}
        href={href}
        onClick={onNavigate}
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
      onClick={onNavigate}
    >
      <IconComponent className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </Link>
  );
}

export function DashboardNavigation({
  desktopExtraItems = [],
  groups,
  primaryItems,
}: {
  desktopExtraItems?: MobileNavigationItem[];
  groups: MobileNavigationGroup[];
  primaryItems: MobileNavigationItem[];
}) {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [drawerQuery, setDrawerQuery] = useState("");
  const activeHref = activeStaffNavigationHref(
    pathname,
    groups.flatMap((group) => group.items.map((item) => item.href)),
  );
  const primaryRouteActive = primaryItems.some((item) => item.href === activeHref);

  const filteredGroups = useMemo(() => {
    const trimmed = drawerQuery.trim();
    if (!trimmed) return groups;
    const flat = groups.flatMap((group) =>
      group.items.map((item) => ({ ...item, group: group.group })),
    );
    const matched = filterStaffNavigationItems(flat, trimmed);
    const matchedKeys = new Set(matched.map((item) => `${item.group}:${item.href}:${item.label}`));
    return groups
      .map((group) => ({
        group: group.group,
        items: group.items.filter((item) => matchedKeys.has(`${group.group}:${item.href}:${item.label}`)),
      }))
      .filter((group) => group.items.length > 0);
  }, [drawerQuery, groups]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open]);

  function openMenu() {
    setDrawerQuery("");
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
    setOpen(true);
  }

  function closeMenu() {
    dialogRef.current?.close();
  }

  return (
    <>
      <nav aria-label="เมนูลัด" className="campus-navigation">
        {primaryItems.map((item) => (
          <DashboardNavLink
            active={item.href === activeHref}
            href={item.href}
            icon={item.icon}
            key={item.href}
            label={item.mobileLabel ?? item.label}
            mobile
          />
        ))}
        {desktopExtraItems.map((item) => (
          <DashboardNavLink
            active={item.href === activeHref}
            desktopOnly
            href={item.href}
            icon={item.icon}
            key={item.href}
            label={item.mobileLabel ?? item.label}
            mobile
          />
        ))}
        <button
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="เมนูทั้งหมด"
          className={cn(
            "flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-1 text-center text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40",
            open || !primaryRouteActive
              ? "bg-brand-soft text-brand-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-card-foreground",
          )}
          onClick={openMenu}
          type="button"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
          <span>เมนู</span>
        </button>
      </nav>

      <dialog
        aria-labelledby="mobile-navigation-title"
        className="campus-menu fixed inset-0 m-0 ml-auto h-dvh max-h-none w-[min(22rem,calc(100vw-1.5rem))] max-w-none overflow-hidden border-0 bg-surface p-0 text-card-foreground"
        onClose={() => {
          setOpen(false);
          setDrawerQuery("");
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            closeMenu();
          }
        }}
        ref={dialogRef}
      >
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex min-h-16 items-center justify-between gap-3 border-b px-4">
            <div>
              <p className="text-xs text-muted-foreground">NCSS 2026</p>
              <h2 className="font-semibold" id="mobile-navigation-title">เมนูทั้งหมด</h2>
            </div>
            <button
              aria-label="ปิดเมนู"
              className="inline-flex h-11 w-11 items-center justify-center rounded-md border bg-card text-foreground hover:bg-muted"
              onClick={closeMenu}
              type="button"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="border-b px-4 py-3">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                aria-label="กรองรายการเมนู"
                className="h-11 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/35"
                onChange={(event) => setDrawerQuery(event.target.value)}
                placeholder="กรองเมนู…"
                type="search"
                value={drawerQuery}
              />
            </div>
          </div>

          <nav aria-label="เมนูหลัก" className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 pb-8">
            {filteredGroups.length ? (
              filteredGroups.map((group) => (
                <section key={group.group}>
                  <h3 className="mb-1 px-3 text-xs font-semibold text-muted-foreground">
                    {group.group}
                  </h3>
                  <div className="space-y-1">
                    {group.items.map((item) => (
                      <DashboardNavLink
                        active={item.href === activeHref}
                        href={item.href}
                        icon={item.icon}
                        key={item.href}
                        label={item.label}
                        onNavigate={closeMenu}
                      />
                    ))}
                  </div>
                </section>
              ))
            ) : (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                ไม่พบเมนูที่ตรงกับ “{drawerQuery.trim()}”
              </p>
            )}
            {drawerQuery.trim() ? null : (
              <section aria-labelledby="mobile-nav-account">
                <h3 className="mb-1 px-3 text-xs font-semibold text-muted-foreground" id="mobile-nav-account">
                  บัญชีของฉัน
                </h3>
                <div className="space-y-1">
                  <Link
                    className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    href="/account/profile"
                    onClick={closeMenu}
                  >
                    <UsersRound className="h-5 w-5" aria-hidden="true" />
                    โปรไฟล์ของฉัน
                  </Link>
                  <Link
                    className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    href="/account/password"
                    onClick={closeMenu}
                  >
                    <KeyRound className="h-5 w-5" aria-hidden="true" />
                    เปลี่ยนรหัสผ่าน
                  </Link>
                </div>
              </section>
            )}
          </nav>
        </div>
      </dialog>
    </>
  );
}
