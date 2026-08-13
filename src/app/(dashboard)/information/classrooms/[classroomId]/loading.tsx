function Skeleton({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-md bg-muted ${className}`} />;
}

export default function ClassroomInformationLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="กำลังโหลดข้อมูลห้องเรียน">
      <Skeleton className="h-5 w-64 max-w-full" />
      <header className="space-y-2">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-5 w-96 max-w-full" />
      </header>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => <Skeleton className="h-24 w-full" key={item} />)}
      </div>
      <section className="space-y-4">
        <Skeleton className="h-28 w-full rounded-xl" />
        <div className="flex gap-2 overflow-hidden">
          {[0, 1, 2, 3].map((item) => <Skeleton className="h-11 w-36 shrink-0 rounded-full" key={item} />)}
        </div>
      </section>
      <section className="space-y-3 rounded-xl border bg-card p-5">
        <Skeleton className="h-7 w-48" />
        {[0, 1, 2, 3, 4].map((item) => <Skeleton className="h-20 w-full" key={item} />)}
      </section>
      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <Skeleton className="h-80 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
      <span className="sr-only">กำลังจัดลำดับนักเรียนที่ควรติดตาม กรุณารอสักครู่</span>
    </div>
  );
}
