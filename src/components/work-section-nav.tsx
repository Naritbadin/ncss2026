import { SectionNav } from "@/components/ui/section-nav";
import type { StaffSystemRole } from "@/lib/staff-role";

export function WorkSectionNav({ activeHref, role }: { activeHref: string; role: StaffSystemRole }) {
  const items = [
    { href: "/calendar", label: "ปฏิทิน" },
    { href: "/work", label: "งาน" },
    { href: "/incoming-documents", label: role === "admin" || role === "executive" ? "หนังสือเข้า" : "หนังสือที่ได้รับมอบหมาย" },
    { href: "/work/archive", label: "คลังงาน" },
    ...(role === "admin" ? [{ href: "/work/groups", label: "สมาชิกกลุ่มงาน" }] : []),
  ];
  return <SectionNav activeHref={activeHref} items={items} label="งานและเอกสาร" />;
}
