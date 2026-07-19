import Link from "next/link";
import { Home, SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function StudentNotFound() {
  return (
    <section className="mx-auto flex min-h-[60vh] w-full max-w-2xl items-center justify-center py-6">
      <div className="w-full rounded-lg border bg-card p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <SearchX className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-semibold">ไม่พบข้อมูลที่ต้องการ</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          ข้อมูลอาจถูกย้ายหรือยังไม่พร้อมใช้งาน กรุณากลับหน้าหลักแล้วลองอีกครั้ง
        </p>
        <Button asChild className="mt-5">
          <Link href="/student">
            <Home className="h-4 w-4" aria-hidden="true" />
            กลับหน้าหลัก
          </Link>
        </Button>
      </div>
    </section>
  );
}
