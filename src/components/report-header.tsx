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
    <div className="report-header panel-surface relative space-y-5 overflow-hidden rounded-xl p-5 pt-7 sm:p-7 sm:pt-8">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-brand" />
      <PageHeader actions={actions} description={description} title={title} />
      {views?.length ? (
        <SectionNav
          activeHref={activeView}
          className="border-0 bg-slate-100/80 shadow-none"
          items={views}
          label="มุมมองรายงาน"
        />
      ) : null}
    </div>
  );
}
