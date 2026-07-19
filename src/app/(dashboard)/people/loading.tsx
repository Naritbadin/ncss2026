import { PageLoading } from "@/components/page-loading";

export default function PeopleLoading() {
  return <PageLoading cards={4} chart={false} rows={10} titleWidth="w-64" />;
}
