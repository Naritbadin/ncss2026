import { PageLoading } from "@/components/page-loading";

export default function CalendarLoading() {
  return <PageLoading cards={2} filters={false} rows={5} titleWidth="w-60" />;
}

