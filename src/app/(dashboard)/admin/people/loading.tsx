import { PageLoading } from "@/components/page-loading";

export default function AdminPeopleLoading() {
  return <PageLoading cards={3} chart={false} rows={10} titleWidth="w-72" />;
}

