import Link from "next/link";
import { BarChart3, ClipboardCheck, DatabaseZap, Search, ShieldCheck, UserRoundCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
      <section>
        <p className="text-sm font-medium text-brand">ช่วยเหลือ</p>
        <h2 className="mt-1 text-2xl font-semibold">เริ่มใช้งานระบบ</h2>
        <p className="mt-1 max-w-2xl text-muted-foreground">
          คู่มือสั้นสำหรับงานที่ต้องทำบ่อย เลือกงานที่ต้องการ ระบบจะพาไปยังหน้าที่เกี่ยวข้องทันที
        </p>
      </section>

      <Card className="border-brand-border bg-brand-soft">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRoundCheck className="h-5 w-5" />
            เริ่มใช้งานวันนี้
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          {items.map((item) => (
            <HelpCard item={item} key={item.href} />
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DatabaseZap className="h-5 w-5" />
            ข้อมูลผิดควรทำอย่างไร
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          <Hint title="ชื่อหรือห้องไม่ถูกต้อง" description="ให้ admin เปิดทะเบียนกลาง แล้วค้นหาชื่อเพื่อแก้ข้อมูลหรือย้ายห้อง พร้อมระบุเหตุผลทุกครั้ง" />
          <Hint title="ค้นหาไม่เจอ" description="ตรวจว่าบุคคลนั้นยังเป็นข้อมูลปัจจุบันหรือไม่ ถ้าย้ายออก/จบ/เกษียณ ให้ค้นหาในทะเบียนกลางแทน" />
        </CardContent>
      </Card>
    </div>
  );
}

function HelpCard({ item }: { item: HelpItem }) {
  return (
    <div className="rounded-md border bg-white p-4">
      <p className="font-semibold">{item.title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
      <Button asChild className="mt-4 w-full" variant="outline">
        <Link href={item.href}>
          <Search className="h-4 w-4" />
          {item.label}
        </Link>
      </Button>
    </div>
  );
}

function RoleGuide({ icon: Icon, steps, title }: { icon: React.ElementType; steps: string[]; title: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="h-5 w-5 text-brand" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="space-y-2 text-sm text-muted-foreground">
          {steps.map((step, index) => (
            <li className="flex gap-2" key={step}>
              <span className="font-semibold text-foreground">{index + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

function Hint({ description, title }: { description: string; title: string }) {
  return (
    <div className="rounded-md border bg-muted/30 p-4">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
