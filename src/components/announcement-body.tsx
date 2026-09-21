import { ChevronDown } from "lucide-react";

export function AnnouncementBody({ body, alwaysShow = false }: { body: string; alwaysShow?: boolean }) {
  const long = body.length > 260 || body.split("\n").length > 4;
  if (alwaysShow || !long) {
    return <p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-muted-foreground">{body}</p>;
  }

  return (
    <details className="group mt-2 text-sm">
      <summary className="cursor-pointer list-none rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span className="line-clamp-3 whitespace-pre-line break-words leading-6 text-muted-foreground group-open:hidden">{body}</span>
        <span className="inline-flex min-h-11 items-center gap-1 font-medium text-brand-foreground">
          <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" />
          <span className="group-open:hidden">อ่านรายละเอียดทั้งหมด</span>
          <span className="hidden group-open:inline">ย่อรายละเอียด</span>
        </span>
      </summary>
      <p className="whitespace-pre-line break-words leading-6 text-muted-foreground">{body}</p>
    </details>
  );
}
