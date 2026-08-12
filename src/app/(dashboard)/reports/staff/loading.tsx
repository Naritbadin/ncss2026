function Skeleton({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-md bg-muted ${className}`} />;
}

export default function StaffReportLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="กำลังโหลดรายงานบุคลากร">
      <header className="space-y-2">
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="h-5 w-64 max-w-full" />
      </header>
      <Skeleton className="h-12 w-full" />

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="grid lg:grid-cols-[minmax(18rem,0.82fr)_minmax(0,1.18fr)]">
          <div className="space-y-4 bg-brand-soft/55 p-6">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-8 w-56 max-w-full" />
            <Skeleton className="h-5 w-full" />
          </div>
          <div className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div className="space-y-2 bg-card p-5" key={item}>
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-14" />
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="flex gap-2 overflow-hidden">
        {[0, 1, 2, 3, 4].map((item) => <Skeleton className="h-11 w-36 shrink-0 rounded-full" key={item} />)}
      </div>
      <Skeleton className="h-28 w-full" />
      <section className="space-y-3">
        <Skeleton className="h-7 w-52" />
        {[0, 1, 2, 3, 4].map((item) => <Skeleton className="h-16 w-full" key={item} />)}
      </section>
      <span className="sr-only">กำลังเตรียมข้อมูลการมาปฏิบัติงาน กรุณารอสักครู่</span>
    </div>
  );
}
