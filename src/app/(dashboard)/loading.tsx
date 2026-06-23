export default function DashboardLoading() {
  return (
    <main className="space-y-6">
      <section className="space-y-2">
        <div className="h-4 w-28 animate-pulse rounded bg-muted" />
        <div className="h-8 w-64 max-w-full animate-pulse rounded bg-muted" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-muted" />
      </section>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div className="h-28 animate-pulse rounded-lg border bg-white" key={index} />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-lg border bg-white" />
    </main>
  );
}
