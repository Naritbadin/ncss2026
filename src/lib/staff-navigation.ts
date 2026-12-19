export type StaffBreadcrumbItem = {
  href?: string;
  label: string;
};

type NestedBreadcrumbRule = {
  leaf: (match: RegExpMatchArray) => string;
  parentHref: string;
  parentLabel: string;
  pattern: RegExp;
};

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const nestedBreadcrumbRules: readonly NestedBreadcrumbRule[] = [
  { pattern: /^\/information\/levels\/([^/]+)$/, parentHref: "/information", parentLabel: "สารสนเทศนักเรียน", leaf: (m) => `ระดับชั้น ${safeDecode(m[1])}` },
  { pattern: /^\/information\/classrooms\/[^/]+$/, parentHref: "/information", parentLabel: "สารสนเทศนักเรียน", leaf: () => "รายห้องเรียน" },
  { pattern: /^\/information\/students\/[^/]+$/, parentHref: "/information", parentLabel: "สารสนเทศนักเรียน", leaf: () => "ข้อมูลนักเรียน" },
  { pattern: /^\/people\/students\/[^/]+$/, parentHref: "/people", parentLabel: "ค้นหาข้อมูลพื้นฐาน", leaf: () => "แฟ้มนักเรียน" },
  { pattern: /^\/people\/staff\/[^/]+$/, parentHref: "/people", parentLabel: "ค้นหาข้อมูลพื้นฐาน", leaf: () => "แฟ้มบุคลากร" },
  { pattern: /^\/reports\/attendance\/absent$/, parentHref: "/reports/attendance", parentLabel: "รายงานการมาเรียน", leaf: () => "รายชื่อขาด/สาย" },
  { pattern: /^\/reports\/attendance\/students\/[^/]+$/, parentHref: "/reports/attendance", parentLabel: "รายงานการมาเรียน", leaf: () => "ประวัติรายบุคคล" },
  { pattern: /^\/reports\/staff\/people\/[^/]+$/, parentHref: "/reports/staff", parentLabel: "รายงานบุคลากร", leaf: () => "ประวัติลงเวลารายบุคคล" },
  { pattern: /^\/reports\/sdq\/classrooms\/[^/]+$/, parentHref: "/reports/sdq", parentLabel: "รายงาน SDQ", leaf: () => "รายห้องเรียน" },
  { pattern: /^\/reports\/sdq\/students\/[^/]+$/, parentHref: "/reports/sdq", parentLabel: "รายงาน SDQ", leaf: () => "ผลประเมินรายบุคคล" },
  { pattern: /^\/sdq\/teacher\/status$/, parentHref: "/sdq/teacher", parentLabel: "แบบประเมิน SDQ", leaf: () => "สถานะการประเมิน" },
  { pattern: /^\/sdq\/teacher\/assess\/[^/]+$/, parentHref: "/sdq/teacher", parentLabel: "แบบประเมิน SDQ", leaf: () => "บันทึกแบบประเมิน" },
  { pattern: /^\/sdq\/teacher\/students\/[^/]+$/, parentHref: "/sdq/teacher", parentLabel: "แบบประเมิน SDQ", leaf: () => "ผลประเมินรายบุคคล" },
  { pattern: /^\/student-care\/students\/[^/]+$/, parentHref: "/student-care", parentLabel: "ดูแลช่วยเหลือนักเรียน", leaf: () => "แฟ้มดูแลนักเรียน" },
  { pattern: /^\/admin\/student-care\/[^/]+\/[^/]+$/, parentHref: "/admin/student-care", parentLabel: "จัดการดูแลนักเรียน", leaf: () => "รายละเอียดบันทึก" },
  { pattern: /^\/admin\/sdq\/rounds$/, parentHref: "/admin/sdq", parentLabel: "จัดการ SDQ", leaf: () => "รอบการประเมิน" },
  { pattern: /^\/admin\/lifecycle\/history$/, parentHref: "/admin/lifecycle", parentLabel: "รับเข้า/ย้ายออก/จบ", leaf: () => "ประวัติการเปลี่ยนสถานะ" },
  { pattern: /^\/work\/new$/, parentHref: "/work", parentLabel: "งาน", leaf: () => "เพิ่มงานใหม่" },
  { pattern: /^\/work\/groups$/, parentHref: "/work", parentLabel: "งาน", leaf: () => "จัดการกลุ่มงาน" },
  { pattern: /^\/work\/archive$/, parentHref: "/work", parentLabel: "งาน", leaf: () => "คลังงาน" },
  { pattern: /^\/work\/[^/]+$/, parentHref: "/work", parentLabel: "งาน", leaf: () => "รายละเอียดงาน" },
  { pattern: /^\/incoming-documents\/new$/, parentHref: "/incoming-documents", parentLabel: "หนังสือเข้า", leaf: () => "ลงทะเบียนหนังสือเข้า" },
  { pattern: /^\/incoming-documents\/[^/]+$/, parentHref: "/incoming-documents", parentLabel: "หนังสือเข้า", leaf: () => "รายละเอียดหนังสือเข้า" },
  { pattern: /^\/calendar\/events\/[^/]+\/edit$/, parentHref: "/calendar", parentLabel: "ปฏิทินโรงเรียน", leaf: () => "แก้ไขกิจกรรม" },
];

/** Select one visible menu for a nested route; the admin dashboard is exact-only. */
export function activeStaffNavigationHref(pathname: string, hrefs: readonly string[]) {
  return hrefs
    .filter((href) => pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.length - a.length)[0] ?? null;
}

/** Return clickable breadcrumbs only for nested staff routes. */
export function buildStaffBreadcrumbs(pathname: string, homeHref: string): StaffBreadcrumbItem[] {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  for (const rule of nestedBreadcrumbRules) {
    const match = normalized.match(rule.pattern);
    if (match) {
      return [
        { href: homeHref, label: "หน้าแรก" },
        { href: rule.parentHref, label: rule.parentLabel },
        { label: rule.leaf(match) },
      ];
    }
  }
  return [];
}

/** Filter navigation items by multi-token Thai/English query across label, group, href, and keywords. */
export function filterStaffNavigationItems<
  T extends { group: string; href: string; keywords?: string; label: string },
>(items: readonly T[], query: string): T[] {
  const trimmed = query.trim().toLocaleLowerCase("th-TH");
  if (!trimmed) return [...items];
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    const haystack = `${item.label} ${item.group} ${item.href} ${item.keywords ?? ""}`.toLocaleLowerCase("th-TH");
    return tokens.every((token) => haystack.includes(token));
  });
}

function firstBaseChar(text: string): string {
  const cleaned = text.trim().replace(/^[\p{M}\s]+/u, "");
  return Array.from(cleaned)[0] ?? "";
}

/** Extract compact avatar initials (one base character per name part, safe for Thai and Latin). */
export function staffInitials(firstname: string, lastname: string): string {
  const first = firstBaseChar(firstname);
  const last = firstBaseChar(lastname);
  const combined = `${first}${last}`.trim();
  if (!combined) return "น";
  return /^[a-z]+$/i.test(combined) ? combined.toUpperCase() : combined;
}
