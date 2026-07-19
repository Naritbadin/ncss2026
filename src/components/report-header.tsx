import { PageHeader } from "@/components/ui/page-header";
import { SectionNav, type SectionNavItem } from "@/components/ui/section-nav";

export function ReportHeader({
  actions,
  activeView,
  description,
  title,
  views,
}: {
  actions?: React.ReactNode;
  activeView?: string;
  description: React.ReactNode;
  title: string;
  views?: SectionNavItem[];
}) {
  return (
    <div className="space-y-4">
      <PageHeader actions={actions} description={description} eyebrow="รายงาน" title={title} />
      {views?.length ? (
        <SectionNav activeHref={activeView} items={views} label="มุมมองรายงาน" />
      ) : null}
    </div>
  );
}
