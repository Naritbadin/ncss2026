import Link from "next/link";
import { Home, SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function DashboardNotFound() {
  return (
    <section className="mx-auto flex min-h-[60vh] w-full max-w-2xl items-center justify-center p-6">
      <section className="w-full rounded-lg border bg-white p-6 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <SearchX className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-semibold">ไม่พบหน้าหรือข้อมูลที่ต้องการ</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          ลิงก์นี้อาจถูกเปลี่ยน ย้าย หรือคุณอาจไม่มีสิทธิ์เข้าถึงข้อมูลส่วนนี้
        </p>
        <Button asChild className="mt-5">
          <Link href="/teacher">
            <Home className="h-4 w-4" />
            กลับหน้าแรก
          </Link>
        </Button>
      </section>
    </section>
  );
}
