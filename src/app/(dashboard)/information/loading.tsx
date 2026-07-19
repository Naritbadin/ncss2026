export default function InformationLoading() {
  return (
    <div aria-label="กำลังโหลด Dashboard สารสนเทศ" className="space-y-6" role="status">
      <div className="space-y-2">
        <div className="h-4 w-32 animate-pulse rounded-sm bg-muted" />
        <div className="h-8 w-72 max-w-full animate-pulse rounded-sm bg-muted" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded-sm bg-muted" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div className="h-28 animate-pulse rounded-lg border bg-card" key={item} />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="h-96 animate-pulse rounded-lg border bg-card" />
        <div className="h-96 animate-pulse rounded-lg border bg-card" />
      </div>
      <div className="h-80 animate-pulse rounded-lg border bg-card" />
    </div>
  );
}
