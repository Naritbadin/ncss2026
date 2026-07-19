import Link from "next/link";
import { BarChart3, ChevronRight, ClipboardCheck, DatabaseZap, Search, ShieldCheck } from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";

type HelpItem = {
  description: string;
  href: string;
  label: string;
  title: string;
};

const teacherItems: HelpItem[] = [
  {
    title: "เริ่มจากงานวันนี้",
    description: "ลงเวลามาทำงาน ดูห้องที่ปรึกษา และเปิดเช็คชื่อนักเรียนจากหน้าเดียว",
    href: "/teacher",
    label: "เปิดงานวันนี้",
  },
  {
    title: "เช็คชื่อให้เร็ว",
    description: "ระบบตั้งค่าเริ่มต้นเป็นมาเรียนทั้งห้อง ครูแก้เฉพาะคนที่สาย ลา หรือขาด แล้วกดยืนยัน",
    href: "/homeroom",
    label: "เปิดเช็คชื่อ",
  },
  {
    title: "ดูข้อมูลพื้นฐาน",
    description: "ค้นหานักเรียนหรือบุคลากรปัจจุบันได้ แต่ไม่เห็นประวัติการมาเรียนหรือการลงเวลาของผู้อื่น",
    href: "/people",
    label: "ค้นหาข้อมูล",
  },
];

const adminItems: HelpItem[] = [
  {
    title: "ตรวจงานประจำวัน",
    description: "ดูห้องที่ยังไม่เช็คชื่อ บุคลากรที่ยังไม่ลงเวลา และรายการที่รอตรวจสอบ",
    href: "/admin",
    label: "เปิดหน้าธุรการ",
  },
  {
    title: "จัดการทะเบียนกลาง",
    description: "ค้นหาทุกสถานะ แก้ไขข้อมูลรายบุคคล ย้ายห้อง และตรวจสถานะข้อมูลก่อนใช้งานจริง",
    href: "/admin/people",
    label: "เปิดทะเบียนกลาง",
  },
  {
    title: "ตรวจความพร้อมข้อมูล",
    description: "ใช้เมื่อมีข้อมูลผิดปกติ เช่น นักเรียนไม่มีห้อง ไม่มีเลขที่ หรือขาดรูปโปรไฟล์",
    href: "/admin/data-health",
    label: "ตรวจข้อมูล",
  },
];

const executiveItems: HelpItem[] = [
  {
    title: "ดูภาพรวมโรงเรียน",
    description: "เริ่มจาก dashboard ผู้บริหารเพื่อดูสรุปการมาเรียนและการมาปฏิบัติงาน",
    href: "/executive",
    label: "เปิดภาพรวม",
  },
  {
    title: "เปิดรายงานการมาเรียน",
    description: "เลือกดูรายวันหรือรายเดือน และเจาะรายห้องเพื่อดูรายละเอียด",
    href: "/reports/attendance",
    label: "ดูรายงานนักเรียน",
  },
  {
    title: "เปิดรายงานบุคลากร",
    description: "ดูการมาปฏิบัติงานรายวันหรือรายเดือน โดยไม่มีสิทธิ์แก้ไขข้อมูล",
    href: "/reports/staff",
    label: "ดูรายงานบุคลากร",
  },
];

export default async function HelpPage() {
  const user = await requireUser();
  const items = user.role === "admin" ? adminItems : user.role === "executive" ? executiveItems : teacherItems;

  return (
    <div className="space-y-6">
      <PageHeader
        description="คู่มือสั้นสำหรับงานที่ต้องทำบ่อย เลือกงานที่ต้องการ ระบบจะพาไปยังหน้าที่เกี่ยวข้องทันที"
        eyebrow="ช่วยเหลือ"
        title="เริ่มใช้งานระบบ"
      />

      <section aria-labelledby="help-frequent-heading" className="space-y-3">
        <h2 className="text-lg font-semibold" id="help-frequent-heading">งานที่ใช้บ่อย</h2>
        <nav aria-label="งานที่ใช้บ่อย" className="divide-y overflow-hidden rounded-lg border bg-card">
          {items.map((item) => (
            <HelpLink item={item} key={item.href} />
          ))}
        </nav>
      </section>

      <section aria-labelledby="help-role-heading" className="space-y-3">
        <h2 className="text-lg font-semibold" id="help-role-heading">ขั้นตอนตามบทบาท</h2>
        <div className="grid gap-x-8 gap-y-5 border-y py-5 lg:grid-cols-3">
        <RoleGuide
          icon={ClipboardCheck}
          title="สำหรับครู"
          steps={["ลงเวลาในหน้า งานวันนี้", "เช็คชื่อนักเรียนเฉพาะห้องที่ปรึกษา", "ดูสรุปห้องที่ปรึกษาเมื่อต้องตรวจย้อนหลัง"]}
        />
        <RoleGuide
          icon={ShieldCheck}
          title="สำหรับธุรการ/Admin"
          steps={["ตรวจห้องที่ยังไม่ส่งเช็คชื่อ", "ตรวจรายการลงเวลาที่รอยืนยัน", "ใช้ทะเบียนกลางเมื่อมีการแก้ไขข้อมูลคนหรือห้อง"]}
        />
        <RoleGuide
          icon={BarChart3}
          title="สำหรับผู้บริหาร"
          steps={["ดูภาพรวมโรงเรียนก่อน", "เลือกดูรายงานรายวันหรือรายเดือน", "ใช้ปฏิทินโรงเรียนดูบริบทกิจกรรมของวันนั้น"]}
        />
        </div>
      </section>

      <section aria-labelledby="help-data-heading" className="space-y-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold" id="help-data-heading">
            <DatabaseZap className="h-5 w-5 text-brand" aria-hidden="true" />
            ข้อมูลผิดควรทำอย่างไร
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">แนวทางเบื้องต้นก่อนแจ้งผู้ดูแลระบบ</p>
        </div>
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Hint title="ชื่อหรือห้องไม่ถูกต้อง" description="ให้ admin เปิดทะเบียนกลาง แล้วค้นหาชื่อเพื่อแก้ข้อมูลหรือย้ายห้อง พร้อมระบุเหตุผลทุกครั้ง" />
          <Hint title="ค้นหาไม่เจอ" description="ตรวจว่าบุคคลนั้นยังเป็นข้อมูลปัจจุบันหรือไม่ ถ้าย้ายออก/จบ/เกษียณ ให้ค้นหาในทะเบียนกลางแทน" />
        </dl>
      </section>
    </div>
  );
}

function HelpLink({ item }: { item: HelpItem }) {
  return (
    <Link
      className="group flex min-h-20 items-center gap-4 px-4 py-3 transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
      href={item.href}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-foreground">
        <Search className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{item.title}</span>
        <span className="mt-1 block text-sm text-muted-foreground">{item.description}</span>
      </span>
      <span className="hidden shrink-0 items-center gap-1 text-sm font-medium text-brand sm:inline-flex">
        {item.label}
        <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
    </Link>
  );
}

function RoleGuide({ icon: Icon, steps, title }: { icon: React.ElementType; steps: string[]; title: string }) {
  return (
    <section>
        <h3 className="flex items-center gap-2 font-semibold">
          <Icon className="h-5 w-5 text-brand" />
          {title}
        </h3>
        <ol className="mt-3 space-y-2 text-sm text-muted-foreground">
          {steps.map((step, index) => (
            <li className="flex gap-2" key={step}>
              <span className="font-semibold text-foreground">{index + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
    </section>
  );
}

function Hint({ description, title }: { description: string; title: string }) {
  return (
    <div className="border-l-2 border-brand-border pl-4">
      <dt className="font-semibold">{title}</dt>
      <dd className="mt-1 text-sm text-muted-foreground">{description}</dd>
    </div>
  );
}
