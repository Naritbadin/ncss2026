export default function SdqReportLoading() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดรายงาน SDQ" className="space-y-6" role="status">
      <div className="space-y-3">
        <div className="h-8 w-56 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
        <div className="h-5 w-80 max-w-full animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
      </div>
      <div className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="h-24 animate-pulse bg-card motion-reduce:animate-none" key={index} />
        ))}
      </div>
      <div className="h-40 animate-pulse rounded-xl border bg-card motion-reduce:animate-none" />
      <div className="space-y-3 rounded-xl border bg-card p-4 sm:p-6">
        {Array.from({ length: 5 }, (_, index) => (
          <div className="h-16 animate-pulse rounded-md bg-muted motion-reduce:animate-none" key={index} />
        ))}
      </div>
      <span className="sr-only">กำลังโหลดรายงาน SDQ กรุณารอสักครู่</span>
    </div>
  );
}
