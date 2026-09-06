import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { createIncomingDocumentAndRedirect } from "@/actions/work-management";
import { IncomingDocumentForm } from "@/components/incoming-document-form";
import { WorkSectionNav } from "@/components/work-section-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireRole } from "@/lib/auth";
import { bangkokNow } from "@/lib/school-time";
import { getWorkFormOptions } from "@/lib/work-management-data";

export const dynamic = "force-dynamic";

export default async function NewIncomingDocumentPage() {
  const user = await requireRole(["admin", "executive"]);
  const { assignees, workGroups } = await getWorkFormOptions();
  const today = bangkokNow().date;
  return <div className="space-y-6">
    <WorkSectionNav activeHref="/incoming-documents" role={user.role} />
    <PageHeader title="รับหนังสือเข้า" description="ระบบจะออกเลขรับถัดไปของปี พ.ศ. จากวันที่รับโดยอัตโนมัติ" actions={<Button asChild variant="outline"><Link href="/incoming-documents"><ArrowLeft className="h-4 w-4" />กลับรายการ</Link></Button>} />
    <Card><CardHeader><CardTitle>ข้อมูลหนังสือ</CardTitle></CardHeader><CardContent><IncomingDocumentForm action={createIncomingDocumentAndRedirect} assignees={assignees} defaultReceivedOn={today} workGroups={workGroups} /></CardContent></Card>
  </div>;
}
