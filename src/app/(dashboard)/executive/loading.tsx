function Skeleton({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-md bg-muted ${className}`} />;
}

export default function ExecutiveDashboardLoading() {
  return (
    <div className="space-y-8" role="status" aria-label="กำลังโหลดสถานการณ์โรงเรียนวันนี้">
      <header className="space-y-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-5 w-96 max-w-full" />
      </header>

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="grid lg:grid-cols-[minmax(18rem,0.78fr)_minmax(0,1.22fr)]">
          <div className="space-y-4 bg-brand-soft/50 p-6">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-9 w-52 max-w-full" />
            <Skeleton className="h-5 w-full" />
            <div className="grid grid-cols-3 gap-3 pt-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          </div>
          <div className="grid gap-px bg-border sm:grid-cols-2">
            {[0, 1, 2, 3].map((item) => (
              <div className="space-y-4 bg-card p-5" key={item}>
                <Skeleton className="h-10 w-10" />
                <Skeleton className="h-6 w-28" />
                <Skeleton className="h-4 w-36" />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(19rem,0.65fr)]">
        <div className="space-y-3">
          <Skeleton className="h-6 w-52" />
          {[0, 1, 2, 3].map((item) => <Skeleton className="h-20 w-full" key={item} />)}
        </div>
        <div className="space-y-3">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-64 w-full" />
        </div>
      </section>
      <span className="sr-only">กำลังโหลดข้อมูล กรุณารอสักครู่</span>
    </div>
  );
}
