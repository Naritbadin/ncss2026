import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type PageLoadingProps = {
  cards?: number;
  chart?: boolean;
  filters?: boolean;
  rows?: number;
  titleWidth?: string;
};

export function PageLoading({
  cards = 4,
  chart = true,
  filters = true,
  rows = 6,
  titleWidth = "w-64",
}: PageLoadingProps) {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-6" role="status">
      <section className="space-y-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className={cn("h-8 max-w-full", titleWidth)} />
        <Skeleton className="h-4 w-80 max-w-full" />
      </section>

      {filters ? (
        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton className="h-11" key={index} />
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: cards }).map((_, index) => (
          <Card key={index}>
            <CardContent className="space-y-3 pt-6">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>

      {chart ? <Skeleton className="h-72 rounded-lg border bg-white" /> : null}

      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-44" />
        </CardHeader>
        <CardContent className="space-y-3">
          {Array.from({ length: rows }).map((_, index) => (
            <div className="grid gap-3 rounded-md border p-4 md:grid-cols-[1.2fr_0.7fr_0.7fr_0.4fr]" key={index}>
              <Skeleton className="h-5" />
              <Skeleton className="h-5" />
              <Skeleton className="h-5" />
              <Skeleton className="h-9" />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
