import Link from "next/link";
import { BarChart3, ChevronRight, ClipboardCheck, UsersRound } from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import { requireStudentReady } from "@/lib/auth";

export default async function StudentSdqPage() {
  await requireStudentReady();

  return (
    <div className="space-y-6">
      <PageHeader
        description="เลือกแบบประเมินที่ต้องการทำหรือดูผลย้อนหลัง"
        eyebrow="แบบประเมิน SDQ"
        title="เมนูแบบประเมิน"
      />

      <nav aria-label="เมนูแบบประเมิน SDQ" className="grid gap-3 md:grid-cols-3">
        <SdqAction href="/student/sdq/self" icon={ClipboardCheck} title="นักเรียนประเมินตนเอง" description="ตอบแบบประเมิน SDQ ในส่วนของนักเรียน" />
        <SdqAction href="/student/sdq/parent" icon={UsersRound} title="ผู้ปกครองประเมินนักเรียน" description="ให้ผู้ปกครองประเมินผ่านบัญชีนักเรียน" />
        <SdqAction href="/student/sdq/results" icon={BarChart3} title="ผลการประเมิน SDQ" description="ดูผลแปลคะแนนและประวัติย้อนหลัง" />
      </nav>
    </div>
  );
}

function SdqAction({
  description,
  href,
  icon: Icon,
  title,
}: {
  description: string;
  href: string;
  icon: React.ElementType;
  title: string;
}) {
  return (
    <Link
      className="group flex min-h-28 items-center gap-4 rounded-lg border bg-card p-4 transition-colors hover:border-brand-border hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      href={href}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-foreground">
          <Icon className="h-5 w-5 text-brand" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="mt-1 block text-sm text-muted-foreground">{description}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}
