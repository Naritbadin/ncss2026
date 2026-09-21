"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { reportClientError } from "@/components/web-vitals-reporter";

export default function StudentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    reportClientError(error.digest);
    headingRef.current?.focus();
  }, [error.digest]);

  return (
    <section className="mx-auto flex min-h-[60vh] w-full max-w-2xl items-center justify-center py-6">
      <div className="w-full rounded-lg border bg-card p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-700">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-semibold outline-none" ref={headingRef} tabIndex={-1}>โหลดข้อมูลไม่สำเร็จ</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          กรุณาลองโหลดใหม่อีกครั้ง หากยังพบปัญหาให้แจ้งผู้ดูแลระบบพร้อมเวลาที่เกิดเหตุ
        </p>
        <Button className="mt-5" onClick={reset}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          ลองโหลดใหม่
        </Button>
      </div>
    </section>
  );
}
